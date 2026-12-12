import {
  BOT_TOKEN_EMOJIS,
  checkVictoryCondition,
  computeRankings,
  DEFAULT_GAME_SETTINGS,
  DEFAULT_TOKEN_EMOJI,
  FALLBACK_TOKEN_EMOJIS,
  MAX_CHAT_HISTORY,
  MIN_PLAYERS,
  normalizeMapId,
  PLAYER_COLOR_PRESETS,
  reconcileBankSupply,
  resolveTokenEmoji,
  sanitizeGameState,
  sanitizeTokenEmoji,
  TEAM_PRESETS,
  computeTurnDeadline,
  finalizeAuction,
  type BotDifficulty,
  type ChatChannel,
  type ChatMessage,
  type ClientGameState,
  type GameState,
  type LobbyPlayer,
  type MapId,
  type PartialGameSettings,
  type PrivateRoomSnapshot,
  type RoomSessionCredentials,
} from '@capitalloop/shared';
import type { ServerConfig } from '../config';
import { createCryptoRng, generatePrivateRoomCode, generateSecureId } from '../security/codeGenerator';
import { generateSessionToken, hashSessionToken, verifySessionToken } from '../security/tokenAuth';
import type { Logger } from '../services/logger';
import type { PersistenceAdapter } from '../services/persistenceService';
import type { ServerPlayerSeat, ServerRoomRecord } from './roomTypes';

export type RoomOperationResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; error: string };

export interface RoomManagerHooks {
  onRoomUpdated?: (roomCode: string, snapshot: PrivateRoomSnapshot) => void;
  onPlayerKicked?: (socketId: string, roomCode: string, reason: string) => void;
  /** Fires exactly once when a room transitions IN_GAME → FINISHED (match concluded). */
  onMatchConcluded?: (roomCode: string, record: ServerRoomRecord, gameState: GameState) => void;
}

export interface PublicMatchSeatInput {
  nickname: string;
  clientIp: string;
  socketId: string;
  preferredColor?: string;
  preferredTokenEmoji?: string;
  userId?: string | null;
}

const DEFAULT_BOT_NAMES: readonly string[] = [
  'Atlas AI',
  'Nova AI',
  'Orion AI',
  'Vega AI',
  'Midas AI',
  'Apex AI',
  'Titan AI',
];

/** Natural player-style names used for online Quick Match backfill seats. */
const ONLINE_BOT_NAMES: readonly string[] = [
  'Aarav',
  'Rohan',
  'Maya',
  'Kabir',
  'Ananya',
  'Arjun',
  'Priya',
  'Vivaan',
  'Diya',
  'Ishaan',
  'Meera',
  'Dev',
  'Riya',
  'Aditya',
  'Nisha',
  'Siddharth',
  'Kavya',
  'Nikhil',
  'Tanvi',
  'Karan',
  'Sneha',
  'Varun',
  'Pooja',
  'Rahul',
];

function pickRandomItem<T>(items: readonly T[]): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(Math.random() * items.length)];
}

/** Picks a characterful, unused emoji for players joining without a preference. */
function FALLBACK_EMOJI_FOR_ROOM(
  record: ServerRoomRecord,
  usedEmojis: Set<string>,
): string {
  return (
    FALLBACK_TOKEN_EMOJIS.find((e) => !usedEmojis.has(e)) ??
    record.players
      .map((_, i) => FALLBACK_TOKEN_EMOJIS[(record.players.length + i) % FALLBACK_TOKEN_EMOJIS.length]!)
      .find((e) => !usedEmojis.has(e)) ??
    DEFAULT_TOKEN_EMOJI
  );
}

export class RoomManager {
  private readonly rooms = new Map<string, ServerRoomRecord>();
  private readonly socketToSeat = new Map<string, { roomCode: string; playerId: string }>();
  private readonly disconnectTimers = new Map<string, NodeJS.Timeout>();
  private readonly hostMigrationTimers = new Map<string, NodeJS.Timeout>();
  private sweepTimer: NodeJS.Timeout | null = null;
  private hooks: RoomManagerHooks = {};

  constructor(
    private readonly config: ServerConfig,
    private readonly persistence: PersistenceAdapter,
    private readonly logger: Logger,
  ) {}

  setHooks(hooks: RoomManagerHooks): void {
    this.hooks = hooks;
  }

  async init(): Promise<void> {
    await this.persistence.init();
    const persisted = await this.persistence.loadAll();
    const now = Date.now();

    for (const record of persisted) {
      if (this.isRecordExpired(record, now) || record.status === 'MATCH_SETUP') {
        await this.persistence.deleteRoom(record.roomCode);
        continue;
      }

      record.settings = {
        ...DEFAULT_GAME_SETTINGS,
        ...record.settings,
        mapId: normalizeMapId(record.settings.mapId),
      };

      record.players = record.players.map((seat, index) => ({
        ...seat,
        tokenEmoji: resolveTokenEmoji(seat.tokenEmoji, index),
        userId: seat.userId ?? null,
        teamId: seat.teamId ?? null,
      }));

      for (const seat of record.players) {
        if (seat.isBot) {
          seat.isConnected = true;
          seat.socketId = null;
        } else {
          seat.isConnected = false;
          seat.socketId = null;
        }
      }

      if (record.gameState) {
        record.gameState.settings = {
          ...DEFAULT_GAME_SETTINGS,
          ...record.gameState.settings,
          mapId: normalizeMapId(record.gameState.settings.mapId),
        };
        record.gameState.turnTimeExtensions ??= { grantedBy: [], totalSeconds: 0 };
        record.gameState.teams ??= [];
        reconcileBankSupply(record.gameState);
        for (const p of Object.values(record.gameState.players)) {
          p.isConnected = Boolean(p.isBot);
          p.tokenEmoji = resolveTokenEmoji(p.tokenEmoji);
        }
      }

      this.rooms.set(record.roomCode, record);
    }

    this.logger.info('RoomManager initialized', { restoredRooms: this.rooms.size });
    this.sweepTimer = setInterval(() => {
      void this.sweepExpiredRooms();
    }, 60_000);
    this.sweepTimer.unref();
  }

  async shutdown(): Promise<void> {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    for (const t of this.disconnectTimers.values()) clearTimeout(t);
    this.disconnectTimers.clear();
    for (const t of this.hostMigrationTimers.values()) clearTimeout(t);
    this.hostMigrationTimers.clear();
    await this.persistence.flushAll();
  }

  /**
   * Intentionally exposes NO room listing method. Only single-code lookup exists.
   * Private rooms are never discoverable or exposed to public matchmaking.
   */
  getRoomRecord(roomCode: string): ServerRoomRecord | undefined {
    return this.rooms.get(roomCode.toUpperCase());
  }

  isSocketInRoom(socketId: string): boolean {
    return this.socketToSeat.has(socketId);
  }

  /** Returns active socket IDs of all human players currently on the given team. */
  getTeamSocketIds(roomCode: string, teamId: string): string[] {
    const record = this.rooms.get(roomCode.toUpperCase());
    if (!record) return [];

    const sockets: string[] = [];
    for (const seat of record.players) {
      if (seat.isBot || !seat.socketId) continue;
      const effectiveTeamId =
        record.gameState?.players[seat.id]?.teamId ?? seat.teamId ?? null;
      if (effectiveTeamId === teamId) {
        sockets.push(seat.socketId);
      }
    }
    return sockets;
  }

  validateInviteCode(roomCode: string): {
    exists: boolean;
    joinable: boolean;
    reason?: string;
  } {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room) {
      return { exists: false, joinable: false, reason: 'Room not found.' };
    }
    if (room.visibility === 'PUBLIC_MATCH') {
      return { exists: true, joinable: false, reason: 'This is a closed Quick Match table.' };
    }
    if (room.status !== 'LOBBY') {
      return { exists: true, joinable: false, reason: 'Game is already in progress.' };
    }
    if (room.isLocked) {
      return { exists: true, joinable: false, reason: 'Room is currently locked by the host.' };
    }
    if (room.players.length >= room.settings.maxPlayers) {
      return { exists: true, joinable: false, reason: 'Room is full.' };
    }
    return { exists: true, joinable: true };
  }

  createPrivateRoom(input: {
    nickname: string;
    clientIp: string;
    socketId: string;
    preferredColor?: string;
    preferredTokenEmoji?: string;
    userId?: string | null;
    bots?: Array<{ difficulty: BotDifficulty; nickname?: string }>;
  }): RoomOperationResult<{ credentials: RoomSessionCredentials; snapshot: PrivateRoomSnapshot }> {
    const existingCodes = new Set(this.rooms.keys());
    const roomCode = generatePrivateRoomCode(existingCodes);
    const playerId = generateSecureId('plr');
    const sessionToken = generateSessionToken();
    const now = Date.now();

    const color = input.preferredColor ?? PLAYER_COLOR_PRESETS[0]!.hex;
    const tokenEmoji = sanitizeTokenEmoji(input.preferredTokenEmoji) ?? DEFAULT_TOKEN_EMOJI;

    const hostSeat: ServerPlayerSeat = {
      id: playerId,
      nickname: input.nickname.trim(),
      color,
      tokenEmoji,
      userId: input.userId ?? null,
      isHost: true,
      isReady: true,
      isConnected: true,
      isBot: false,
      botDifficulty: null,
      teamId: null,
      joinedAt: now,
      lastSeenAt: now,
      tokenHash: hashSessionToken(sessionToken),
      socketId: input.socketId,
      clientIp: input.clientIp,
    };

    const record: ServerRoomRecord = {
      roomCode,
      status: 'LOBBY',
      visibility: 'PRIVATE',
      isLocked: false,
      hostId: playerId,
      settings: { ...DEFAULT_GAME_SETTINGS },
      players: [hostSeat],
      kickedIps: [],
      chat: [
        {
          id: generateSecureId('msg'),
          roomCode,
          senderId: 'system',
          senderName: 'System',
          senderColor: '#a78bfa',
          text: `${hostSeat.nickname} created private room ${roomCode}. Share the invite link or add AI bots to begin!`,
          timestamp: now,
          isSystem: true,
          channel: 'ALL',
        },
      ],
      gameState: null,
      setupDeadlineAt: null,
      createdAt: now,
      updatedAt: now,
    };

    if (input.bots && input.bots.length > 0) {
      const requestedMax = Math.min(8, Math.max(record.settings.maxPlayers, 1 + input.bots.length));
      record.settings.maxPlayers = requestedMax;
      for (const botSpec of input.bots) {
        if (record.players.length >= record.settings.maxPlayers) break;
        const botSeat = this.buildBotSeat(record, botSpec.difficulty, botSpec.nickname, now);
        record.players.push(botSeat);
      }
    }

    this.rooms.set(roomCode, record);
    this.socketToSeat.set(input.socketId, { roomCode, playerId });
    this.persistence.saveRoom(record, true);

    return {
      ok: true,
      data: {
        credentials: {
          roomCode,
          playerId,
          sessionToken,
          invitePath: `/join/${roomCode}`,
        },
        snapshot: this.toSnapshot(record, playerId),
      },
    };
  }

  /**
   * Creates an isolated public matchmaking table in MATCH_SETUP stage so matched players
   * can review and customize settings before launching the match manually (no auto-start timer).
   * Supports optional backfill bots with realistic names and hidden bot tags on client snapshots.
   * Never touches or exposes any PRIVATE room.
   */
  createPublicMatchRoom(input: {
    seats: PublicMatchSeatInput[];
    mapId: MapId;
    gameSpeed: 'NORMAL' | 'FAST';
    botCount?: number;
    botDifficulty?: BotDifficulty;
  }): RoomOperationResult<{
    roomCode: string;
    record: ServerRoomRecord;
    assignments: Array<{ socketId: string; credentials: RoomSessionCredentials }>;
  }> {
    const botCount = Math.max(0, Math.floor(input.botCount ?? 0));
    const totalSeats = input.seats.length + botCount;

    if (input.seats.length < 1 || totalSeats < MIN_PLAYERS) {
      return {
        ok: false,
        code: 'NOT_ENOUGH_PLAYERS',
        error: `Need at least ${MIN_PLAYERS} players to form a Quick Match.`,
      };
    }

    const existingCodes = new Set(this.rooms.keys());
    const roomCode = generatePrivateRoomCode(existingCodes);
    const now = Date.now();

    const players: ServerPlayerSeat[] = [];
    const assignments: Array<{ socketId: string; credentials: RoomSessionCredentials }> = [];
    const usedNames = new Set<string>();
    const usedColors = new Set<string>();
    const usedEmojis = new Set<string>();

    input.seats.forEach((seatInput, idx) => {
      const playerId = generateSecureId('plr');
      const sessionToken = generateSessionToken();

      let displayName = seatInput.nickname.trim();
      if (usedNames.has(displayName.toLowerCase())) {
        const suffix = ` #${idx + 1}`;
        displayName = `${displayName.slice(0, 18 - suffix.length)}${suffix}`;
      }
      usedNames.add(displayName.toLowerCase());

      const color =
        seatInput.preferredColor && !usedColors.has(seatInput.preferredColor.toLowerCase())
          ? seatInput.preferredColor
          : (PLAYER_COLOR_PRESETS.find((c) => !usedColors.has(c.hex.toLowerCase()))?.hex ??
            PLAYER_COLOR_PRESETS[idx % PLAYER_COLOR_PRESETS.length]!.hex);
      usedColors.add(color.toLowerCase());

      const requestedEmoji = sanitizeTokenEmoji(seatInput.preferredTokenEmoji);
      const tokenEmoji =
        requestedEmoji && !usedEmojis.has(requestedEmoji)
          ? requestedEmoji
          : !usedEmojis.has(DEFAULT_TOKEN_EMOJI)
            ? DEFAULT_TOKEN_EMOJI
            : (FALLBACK_TOKEN_EMOJIS.find((e) => !usedEmojis.has(e)) ?? DEFAULT_TOKEN_EMOJI);
      usedEmojis.add(tokenEmoji);

      const seat: ServerPlayerSeat = {
        id: playerId,
        nickname: displayName,
        color,
        tokenEmoji,
        userId: seatInput.userId ?? null,
        isHost: idx === 0,
        isReady: idx === 0,
        isConnected: true,
        isBot: false,
        botDifficulty: null,
        teamId: null,
        joinedAt: now,
        lastSeenAt: now,
        tokenHash: hashSessionToken(sessionToken),
        socketId: seatInput.socketId,
        clientIp: seatInput.clientIp,
      };

      players.push(seat);
      assignments.push({
        socketId: seatInput.socketId,
        credentials: {
          roomCode,
          playerId,
          sessionToken,
          invitePath: `/room/${roomCode}`,
        },
      });
    });

    const botDifficulty: BotDifficulty = input.botDifficulty ?? 'HARD';
    for (let i = 0; i < botCount; i += 1) {
      const availableNames = ONLINE_BOT_NAMES.filter(
        (candidate) => !usedNames.has(candidate.toLowerCase()),
      );
      const nickname =
        pickRandomItem(availableNames) ?? `Player${players.length + 1}`;
      usedNames.add(nickname.toLowerCase());

      const availableColors = PLAYER_COLOR_PRESETS.filter(
        (c) => !usedColors.has(c.hex.toLowerCase()),
      );
      const color =
        pickRandomItem(availableColors)?.hex ??
        PLAYER_COLOR_PRESETS[players.length % PLAYER_COLOR_PRESETS.length]!.hex;
      usedColors.add(color.toLowerCase());

      const availableEmojis = FALLBACK_TOKEN_EMOJIS.filter((e) => !usedEmojis.has(e));
      const tokenEmoji = pickRandomItem(availableEmojis) ?? DEFAULT_TOKEN_EMOJI;
      usedEmojis.add(tokenEmoji);

      players.push({
        id: generateSecureId('plr'),
        nickname,
        color,
        tokenEmoji,
        userId: null,
        isHost: false,
        isReady: true,
        isConnected: true,
        isBot: true,
        botDifficulty,
        teamId: null,
        joinedAt: now,
        lastSeenAt: now,
        tokenHash: '',
        socketId: null,
        clientIp: 'bot',
      });
    }

    const hostId = players[0]!.id;
    const record: ServerRoomRecord = {
      roomCode,
      status: 'MATCH_SETUP',
      visibility: 'PUBLIC_MATCH',
      isLocked: true,
      hostId,
      settings: {
        ...DEFAULT_GAME_SETTINGS,
        mapId: normalizeMapId(input.mapId),
        gameSpeed: input.gameSpeed,
        maxPlayers: players.length,
        turnTimerSeconds: input.gameSpeed === 'FAST' ? 30 : 60,
      },
      players,
      kickedIps: [],
      chat: [
        {
          id: generateSecureId('msg'),
          roomCode,
          senderId: 'system',
          senderName: 'System',
          senderColor: '#a78bfa',
          text: `Quick Match found with ${players.length} players! ${players[0]!.nickname} is configuring match settings — click Ready to start.`,
          timestamp: now,
          isSystem: true,
          channel: 'ALL',
        },
      ],
      gameState: null,
      setupDeadlineAt: null,
      createdAt: now,
      updatedAt: now,
    };

    this.rooms.set(roomCode, record);
    for (const assignment of assignments) {
      this.socketToSeat.set(assignment.socketId, {
        roomCode,
        playerId: assignment.credentials.playerId,
      });
    }
    this.persistence.saveRoom(record, true);

    return { ok: true, data: { roomCode, record, assignments } };
  }

  joinPrivateRoom(input: {
    roomCode: string;
    nickname: string;
    clientIp: string;
    socketId: string;
    preferredColor?: string;
    preferredTokenEmoji?: string;
    userId?: string | null;
  }): RoomOperationResult<{ credentials: RoomSessionCredentials; snapshot: PrivateRoomSnapshot }> {
    const code = input.roomCode.toUpperCase();
    const record = this.rooms.get(code);
    if (!record) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Private room not found. Check your 5-character code.' };
    }
    if (record.visibility === 'PUBLIC_MATCH') {
      return {
        ok: false,
        code: 'ROOM_LOCKED',
        error: 'This Quick Match table is closed to external joins.',
      };
    }
    if (record.status !== 'LOBBY') {
      return {
        ok: false,
        code: 'ROOM_IN_GAME',
        error: 'This private room is already in progress. Unauthorized joining is blocked.',
      };
    }
    if (record.isLocked) {
      return {
        ok: false,
        code: 'ROOM_LOCKED',
        error: 'This private room is locked by the host.',
      };
    }
    if (record.kickedIps.includes(input.clientIp)) {
      return {
        ok: false,
        code: 'PLAYER_KICKED',
        error: 'You were removed from this private room by the host.',
      };
    }
    if (record.players.length >= record.settings.maxPlayers) {
      return {
        ok: false,
        code: 'ROOM_FULL',
        error: `Room is full (${record.settings.maxPlayers}/${record.settings.maxPlayers} players).`,
      };
    }

    const trimmedName = input.nickname.trim();
    const duplicateName = record.players.some(
      (p) => p.nickname.toLowerCase() === trimmedName.toLowerCase(),
    );
    if (duplicateName) {
      return {
        ok: false,
        code: 'NICKNAME_TAKEN',
        error: 'Someone in this room is already using that nickname.',
      };
    }

    const usedColors = new Set(record.players.map((p) => p.color.toLowerCase()));
    const color =
      input.preferredColor && !usedColors.has(input.preferredColor.toLowerCase())
        ? input.preferredColor
        : (PLAYER_COLOR_PRESETS.find((c) => !usedColors.has(c.hex.toLowerCase()))?.hex ??
          PLAYER_COLOR_PRESETS[record.players.length % PLAYER_COLOR_PRESETS.length]!.hex);

    const usedEmojis = new Set(record.players.map((p) => p.tokenEmoji));
    const requestedEmoji = sanitizeTokenEmoji(input.preferredTokenEmoji);
    const tokenEmoji =
      requestedEmoji && !usedEmojis.has(requestedEmoji)
        ? requestedEmoji
        : FALLBACK_EMOJI_FOR_ROOM(record, usedEmojis);

    const playerId = generateSecureId('plr');
    const sessionToken = generateSessionToken();
    const now = Date.now();
    const assignedTeamId =
      record.settings.gameMode === 'TEAM' ? this.pickBalancedTeamId(record) : null;

    const seat: ServerPlayerSeat = {
      id: playerId,
      nickname: trimmedName,
      color,
      tokenEmoji,
      userId: input.userId ?? null,
      isHost: false,
      isReady: false,
      isConnected: true,
      isBot: false,
      botDifficulty: null,
      teamId: assignedTeamId,
      joinedAt: now,
      lastSeenAt: now,
      tokenHash: hashSessionToken(sessionToken),
      socketId: input.socketId,
      clientIp: input.clientIp,
    };

    record.players.push(seat);
    record.updatedAt = now;
    this.appendSystemChat(record, `${seat.nickname} joined the private room.`);
    this.socketToSeat.set(input.socketId, { roomCode: code, playerId });
    this.persistence.saveRoom(record);

    return {
      ok: true,
      data: {
        credentials: {
          roomCode: code,
          playerId,
          sessionToken,
          invitePath: `/join/${code}`,
        },
        snapshot: this.toSnapshot(record),
      },
    };
  }

  addBotToRoom(
    roomCode: string,
    playerId: string,
    sessionToken: string,
    difficulty: BotDifficulty,
    customNickname?: string,
  ): RoomOperationResult<{ botId: string; snapshot: PrivateRoomSnapshot }> {
    const auth = this.authenticateSeat(roomCode, playerId, sessionToken);
    if (!auth.ok) return auth;

    const { record, seat } = auth.data;
    if (!seat.isHost) {
      return { ok: false, code: 'FORBIDDEN', error: 'Only the host can add AI bots.' };
    }
    if (record.status !== 'LOBBY') {
      return { ok: false, code: 'INVALID_PHASE', error: 'Bots can only be added in the lobby.' };
    }
    if (record.players.length >= record.settings.maxPlayers) {
      return {
        ok: false,
        code: 'ROOM_FULL',
        error: `Room is full (${record.settings.maxPlayers}/${record.settings.maxPlayers}). Increase Max Players to add more bots.`,
      };
    }

    const now = Date.now();
    const botSeat = this.buildBotSeat(record, difficulty, customNickname, now);
    record.players.push(botSeat);
    record.updatedAt = now;
    this.appendSystemChat(record, `${botSeat.nickname} (${difficulty} Bot) joined the table.`);
    this.persistence.saveRoom(record);

    return {
      ok: true,
      data: {
        botId: botSeat.id,
        snapshot: this.toSnapshot(record),
      },
    };
  }

  removeBotFromRoom(
    roomCode: string,
    playerId: string,
    sessionToken: string,
    botId: string,
  ): RoomOperationResult<PrivateRoomSnapshot> {
    const auth = this.authenticateSeat(roomCode, playerId, sessionToken);
    if (!auth.ok) return auth;

    const { record, seat } = auth.data;
    if (!seat.isHost) {
      return { ok: false, code: 'FORBIDDEN', error: 'Only the host can remove AI bots.' };
    }
    if (record.status !== 'LOBBY') {
      return { ok: false, code: 'INVALID_PHASE', error: 'Bots can only be removed in the lobby.' };
    }

    const idx = record.players.findIndex((p) => p.id === botId && p.isBot);
    if (idx === -1) {
      return { ok: false, code: 'PLAYER_NOT_FOUND', error: 'Bot not found in lobby.' };
    }

    const [removed] = record.players.splice(idx, 1);
    record.updatedAt = Date.now();
    if (removed) {
      this.appendSystemChat(record, `${removed.nickname} was removed from the table.`);
    }
    this.persistence.saveRoom(record);
    return { ok: true, data: this.toSnapshot(record) };
  }

  updateBotDifficulty(
    roomCode: string,
    playerId: string,
    sessionToken: string,
    botId: string,
    difficulty: BotDifficulty,
  ): RoomOperationResult<PrivateRoomSnapshot> {
    const auth = this.authenticateSeat(roomCode, playerId, sessionToken);
    if (!auth.ok) return auth;

    const { record, seat } = auth.data;
    if (!seat.isHost) {
      return { ok: false, code: 'FORBIDDEN', error: 'Only the host can change bot difficulty.' };
    }
    if (record.status !== 'LOBBY') {
      return { ok: false, code: 'INVALID_PHASE', error: 'Bot difficulty can only be edited in the lobby.' };
    }

    const bot = record.players.find((p) => p.id === botId && p.isBot);
    if (!bot) {
      return { ok: false, code: 'PLAYER_NOT_FOUND', error: 'Bot not found in lobby.' };
    }

    bot.botDifficulty = difficulty;
    record.updatedAt = Date.now();
    this.persistence.saveRoom(record);
    return { ok: true, data: this.toSnapshot(record) };
  }

  reconnectSeat(input: {
    roomCode: string;
    playerId: string;
    sessionToken: string;
    socketId: string;
  }): RoomOperationResult<{
    snapshot: PrivateRoomSnapshot;
    viewerSnapshot: PrivateRoomSnapshot;
    previousSocketId: string | null;
  }> {
    const auth = this.authenticateSeat(input.roomCode, input.playerId, input.sessionToken);
    if (!auth.ok) {
      return auth;
    }

    const { record, seat } = auth.data;
    const previousSocketId = seat.socketId;
    if (previousSocketId && previousSocketId !== input.socketId) {
      this.socketToSeat.delete(previousSocketId);
    }

    this.clearSeatDisconnectTimer(record.roomCode, seat.id);
    if (seat.isHost) {
      this.clearHostMigrationTimer(record.roomCode);
    }

    seat.isConnected = true;
    seat.socketId = input.socketId;
    seat.lastSeenAt = Date.now();
    if (record.gameState && record.gameState.players[seat.id]) {
      record.gameState.players[seat.id]!.isConnected = true;
    }
    record.updatedAt = Date.now();

    this.socketToSeat.set(input.socketId, { roomCode: record.roomCode, playerId: seat.id });
    this.persistence.saveRoom(record);

    return {
      ok: true,
      data: {
        snapshot: this.toSnapshot(record),
        viewerSnapshot: this.toSnapshot(record, seat.id),
        previousSocketId,
      },
    };
  }

  authenticateSeat(
    roomCode: string,
    playerId: string,
    sessionToken: string,
  ): RoomOperationResult<{ record: ServerRoomRecord; seat: ServerPlayerSeat }> {
    const record = this.rooms.get(roomCode.toUpperCase());
    if (!record) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Private room no longer exists.' };
    }
    const seat = record.players.find((p) => p.id === playerId);
    if (!seat || seat.isBot) {
      return { ok: false, code: 'UNAUTHORIZED', error: 'You are not a member of this room.' };
    }
    if (!verifySessionToken(sessionToken, seat.tokenHash)) {
      return { ok: false, code: 'UNAUTHORIZED', error: 'Invalid session credentials.' };
    }
    return { ok: true, data: { record, seat } };
  }

  setPlayerReady(
    roomCode: string,
    playerId: string,
    sessionToken: string,
    isReady: boolean,
  ): RoomOperationResult<PrivateRoomSnapshot> {
    const auth = this.authenticateSeat(roomCode, playerId, sessionToken);
    if (!auth.ok) return auth;

    const { record, seat } = auth.data;
    if (record.status !== 'LOBBY' && record.status !== 'MATCH_SETUP') {
      return { ok: false, code: 'INVALID_PHASE', error: 'Cannot change ready state during a match.' };
    }

    seat.isReady = seat.isHost ? true : isReady;
    record.updatedAt = Date.now();
    this.persistence.saveRoom(record);
    return { ok: true, data: this.toSnapshot(record) };
  }

  updatePlayerProfile(
    roomCode: string,
    playerId: string,
    sessionToken: string,
    updates: { color?: string; tokenEmoji?: string },
  ): RoomOperationResult<PrivateRoomSnapshot> {
    const auth = this.authenticateSeat(roomCode, playerId, sessionToken);
    if (!auth.ok) return auth;

    const { record, seat } = auth.data;
    if (record.status !== 'LOBBY' && record.status !== 'MATCH_SETUP') {
      return { ok: false, code: 'INVALID_PHASE', error: 'Customize token & color before the game starts.' };
    }

    if (updates.color) {
      const taken = record.players.some(
        (p) => p.id !== seat.id && p.color.toLowerCase() === updates.color!.toLowerCase(),
      );
      if (taken) {
        return { ok: false, code: 'COLOR_TAKEN', error: 'Another player already picked that color.' };
      }
      seat.color = updates.color;
    }

    if (updates.tokenEmoji) {
      const emoji = sanitizeTokenEmoji(updates.tokenEmoji);
      if (!emoji) {
        return {
          ok: false,
          code: 'INVALID_EMOJI',
          error: 'Pick a single emoji character as your token.',
        };
      }
      const taken = record.players.some(
        (p) => p.id !== seat.id && p.tokenEmoji === emoji,
      );
      if (taken) {
        return {
          ok: false,
          code: 'TOKEN_TAKEN',
          error: 'Another player already picked that emoji. Try another one!',
        };
      }
      seat.tokenEmoji = emoji;
    }

    record.updatedAt = Date.now();
    this.persistence.saveRoom(record);
    return { ok: true, data: this.toSnapshot(record) };
  }

  /**
   * Section 17 — Team-Based Multiplayer Game Mode.
   */
  assignPlayerTeam(
    roomCode: string,
    playerId: string,
    sessionToken: string,
    targetPlayerId: string,
    teamId: string | null,
  ): RoomOperationResult<PrivateRoomSnapshot> {
    const auth = this.authenticateSeat(roomCode, playerId, sessionToken);
    if (!auth.ok) return auth;

    const { record, seat } = auth.data;
    if (!seat.isHost) {
      return { ok: false, code: 'FORBIDDEN', error: 'Only the host can assign teams.' };
    }
    if (record.settings.gameMode !== 'TEAM') {
      return { ok: false, code: 'INVALID_MODE', error: 'Team assignment requires Team Mode.' };
    }
    if (record.status !== 'LOBBY' && record.status !== 'MATCH_SETUP') {
      return { ok: false, code: 'INVALID_PHASE', error: 'Teams can only be assigned before the game starts.' };
    }
    const target = record.players.find((p) => p.id === targetPlayerId);
    if (!target) {
      return { ok: false, code: 'PLAYER_NOT_FOUND', error: 'Player not found.' };
    }
    if (teamId !== null && !/^[a-z0-9_-]{1,24}$/i.test(teamId)) {
      return { ok: false, code: 'VALIDATION_ERROR', error: 'Invalid team id.' };
    }
    target.teamId = teamId ?? null;
    record.updatedAt = Date.now();
    this.persistence.saveRoom(record);
    return { ok: true, data: this.toSnapshot(record) };
  }

  updateRoomSettings(
    roomCode: string,
    playerId: string,
    sessionToken: string,
    patch: PartialGameSettings,
  ): RoomOperationResult<PrivateRoomSnapshot> {
    const auth = this.authenticateSeat(roomCode, playerId, sessionToken);
    if (!auth.ok) return auth;

    const { record, seat } = auth.data;
    if (!seat.isHost) {
      return { ok: false, code: 'FORBIDDEN', error: 'Only the host can change room settings.' };
    }
    if (record.status !== 'LOBBY' && record.status !== 'MATCH_SETUP') {
      return { ok: false, code: 'INVALID_PHASE', error: 'Settings can only be edited before the match starts.' };
    }

    if (patch.maxPlayers !== undefined && patch.maxPlayers < record.players.length) {
      return {
        ok: false,
        code: 'INVALID_SETTINGS',
        error: `Cannot lower max players below current player count (${record.players.length}).`,
      };
    }

    const prevMode = record.settings.gameMode;
    const normalizedPatch: PartialGameSettings = {
      ...patch,
      ...(patch.mapId ? { mapId: normalizeMapId(patch.mapId) } : {}),
    };

    record.settings = {
      ...record.settings,
      ...normalizedPatch,
    };

    // Auto-balance seats when toggling into TEAM mode; clear when returning to INDIVIDUAL
    if (prevMode !== 'TEAM' && record.settings.gameMode === 'TEAM') {
      for (const p of record.players) {
        if (!p.teamId) {
          p.teamId = this.pickBalancedTeamId(record);
        }
      }
    } else if (prevMode === 'TEAM' && record.settings.gameMode === 'INDIVIDUAL') {
      for (const p of record.players) {
        p.teamId = null;
      }
    }

    record.updatedAt = Date.now();
    this.persistence.saveRoom(record);
    return { ok: true, data: this.toSnapshot(record) };
  }

  toggleRoomLock(
    roomCode: string,
    playerId: string,
    sessionToken: string,
    isLocked: boolean,
  ): RoomOperationResult<PrivateRoomSnapshot> {
    const auth = this.authenticateSeat(roomCode, playerId, sessionToken);
    if (!auth.ok) return auth;

    const { record, seat } = auth.data;
    if (!seat.isHost) {
      return { ok: false, code: 'FORBIDDEN', error: 'Only the host can lock or unlock the room.' };
    }

    record.isLocked = isLocked;
    record.updatedAt = Date.now();
    this.appendSystemChat(
      record,
      isLocked ? 'Host locked the private room.' : 'Host unlocked the private room.',
    );
    this.persistence.saveRoom(record);
    return { ok: true, data: this.toSnapshot(record) };
  }

  kickPlayer(
    roomCode: string,
    playerId: string,
    sessionToken: string,
    targetPlayerId: string,
  ): RoomOperationResult<{ snapshot: PrivateRoomSnapshot; kickedSocketId: string | null }> {
    const auth = this.authenticateSeat(roomCode, playerId, sessionToken);
    if (!auth.ok) return auth;

    const { record, seat } = auth.data;
    if (!seat.isHost) {
      return { ok: false, code: 'FORBIDDEN', error: 'Only the host can remove players.' };
    }
    if (targetPlayerId === seat.id) {
      return { ok: false, code: 'INVALID_TARGET', error: 'Host cannot kick themselves.' };
    }

    const target = record.players.find((p) => p.id === targetPlayerId);
    if (!target) {
      return { ok: false, code: 'PLAYER_NOT_FOUND', error: 'Player not found.' };
    }

    if (record.status === 'IN_GAME' && record.gameState) {
      if (target.isBot && record.visibility !== 'PUBLIC_MATCH') {
        return { ok: false, code: 'INVALID_TARGET', error: 'Use the bot remove control for AI seats.' };
      }

      const state = record.gameState;
      const now = Date.now();
      const kickedSocketId = target.socketId;
      const wasTargetsTurn = state.turnOrder[state.currentPlayerIndex] === target.id;
      const targetState = state.players[target.id];

      if (targetState && !targetState.isBankrupt) {
        const bankruptCount = Object.values(state.players).filter((p) => p.isBankrupt).length;
        targetState.isBankrupt = true;
        targetState.bankruptOrder = bankruptCount + 1;
        targetState.cash = 0;
        targetState.inJail = false;
        targetState.jailTurns = 0;
        targetState.consecutiveDoubles = 0;
        targetState.consecutiveMissedTurns = 0;
        targetState.autoRemoved = true;
        targetState.isConnected = false;

        // Return all properties to the Bank unmortgaged
        for (const prop of Object.values(state.properties)) {
          if (prop.ownerId === target.id) {
            prop.ownerId = null;
            prop.houses = 0;
            prop.mortgaged = false;
          }
        }

        // Return any Prison Free cards to the decks
        if (targetState.jailFreeCards > 0) {
          if (state.decks.chanceJailCardHolderId === target.id) {
            state.decks.chanceJailCardHolderId = null;
            state.decks.chanceOrder.push('chance-jail-free');
          }
          if (state.decks.communityJailCardHolderId === target.id) {
            state.decks.communityJailCardHolderId = null;
            state.decks.communityOrder.push('community-jail-free');
          }
          targetState.jailFreeCards = 0;
        }

        // Cancel pending trades involving the kicked player
        for (const trade of state.trades) {
          if (
            trade.status === 'PENDING' &&
            (trade.proposerId === target.id || trade.recipientId === target.id)
          ) {
            trade.status = 'CANCELLED';
          }
        }

        // Clear any pending debt, tax, card, or purchase decision blocking the game
        let clearedTargetsDebt = false;
        if (state.pendingDebt) {
          if (state.pendingDebt.debtorId === target.id) {
            state.pendingDebt = null;
            clearedTargetsDebt = true;
          } else if (state.pendingDebt.creditorId === target.id) {
            // Redirect creditor to Bank so the active debtor can still settle normally
            state.pendingDebt.creditorId = null;
          }
        }

        if (state.pendingTax?.playerId === target.id) {
          state.pendingTax = null;
        }
        if (state.pendingCard?.drawnByPlayerId === target.id) {
          state.pendingCard = null;
        }
        if (wasTargetsTurn) {
          state.pendingPurchaseTileId = null;
        }

        // Remove kicked player from any active auction and finalize if no bidders remain
        if (state.phase === 'AUCTION_ACTIVE' && state.activeAuction) {
          const auction = state.activeAuction;
          auction.eligiblePlayerIds = auction.eligiblePlayerIds.filter((id) => id !== target.id);
          auction.passedPlayerIds = auction.passedPlayerIds.filter((id) => id !== target.id);

          if (auction.highestBidderId === target.id) {
            const fallbackBid = [...auction.bidHistory]
              .reverse()
              .find((entry) => {
                if (entry.playerId === target.id) return false;
                if (!auction.eligiblePlayerIds.includes(entry.playerId)) return false;
                const bidder = state.players[entry.playerId];
                return Boolean(bidder && !bidder.isBankrupt && bidder.cash >= entry.amount);
              });

            auction.highestBidderId = fallbackBid ? fallbackBid.playerId : null;
            auction.currentBid = fallbackBid ? fallbackBid.amount : 0;
          }

          const remainingBidders = auction.eligiblePlayerIds.filter(
            (id) => !auction.passedPlayerIds.includes(id),
          );
          const shouldFinalizeAuction =
            remainingBidders.length === 0 ||
            (remainingBidders.length === 1 && remainingBidders[0] === auction.highestBidderId);

          if (shouldFinalizeAuction) {
            const done = finalizeAuction(state, createCryptoRng());
            if (!wasTargetsTurn) {
              state.phase = done.grantExtraTurnOnResolve ? 'WAITING_FOR_ROLL' : 'POST_ROLL_ACTIONS';
              state.hasRolledThisTurn = !done.grantExtraTurnOnResolve;
              state.extraTurnPending = false;
              state.turnStartedAt = now;
              state.turnDeadlineAt = computeTurnDeadline(state.settings, now);
            }
          }
        }

        reconcileBankSupply(state);
        state.log.push({
          id: generateSecureId('log'),
          timestamp: now,
          type: 'SYSTEM',
          message: `${target.nickname} was removed from the game by the host.`,
          actorId: target.id,
        });

        const victory = checkVictoryCondition(state);
        if (victory.isGameOver) {
          state.phase = 'GAME_OVER';
          state.winnerId = victory.winnerId;
          state.winnerTeamId = victory.winnerTeamId;
          state.finishedAt = now;
          state.turnDeadlineAt = null;
          state.pendingPurchaseTileId = null;
          state.pendingTax = null;
          state.pendingCard = null;
          state.pendingDebt = null;
          state.activeAuction = null;
          state.rankings = computeRankings(state);
          record.status = 'FINISHED';
          this.hooks.onMatchConcluded?.(record.roomCode, record, state);
        } else if (state.phase !== 'AUCTION_ACTIVE') {
          const currentId = state.turnOrder[state.currentPlayerIndex] ?? '';
          const currentPlayer = state.players[currentId];

          // Immediately advance turn if the kicked player (or any bankrupt player) holds the turn
          if (wasTargetsTurn || !currentPlayer || currentPlayer.isBankrupt) {
            const totalSlots = state.turnOrder.length;
            let nextIndex = state.currentPlayerIndex;
            for (let step = 1; step <= totalSlots; step += 1) {
              const candidateIndex = (state.currentPlayerIndex + step) % totalSlots;
              const candidateId = state.turnOrder[candidateIndex];
              const candidate = candidateId ? state.players[candidateId] : undefined;
              if (candidate && !candidate.isBankrupt) {
                nextIndex = candidateIndex;
                break;
              }
            }

            state.currentPlayerIndex = nextIndex;
            state.turnNumber += 1;
            state.phase = 'WAITING_FOR_ROLL';
            state.hasRolledThisTurn = false;
            state.extraTurnPending = false;
            state.pendingPurchaseTileId = null;
            state.pendingTax = null;
            state.pendingCard = null;
            state.pendingDebt = null;
            state.turnStartedAt = now;
            state.turnDeadlineAt = computeTurnDeadline(state.settings, now);
            state.turnTimeExtensions = { grantedBy: [], totalSeconds: 0 };
          } else if (clearedTargetsDebt && state.phase === 'DEBT_RESOLUTION') {
            // Kicked player owed debt during someone else's turn — resume active player cleanly
            state.phase = 'POST_ROLL_ACTIONS';
            state.hasRolledThisTurn = true;
            state.extraTurnPending = false;
            state.turnStartedAt = now;
            state.turnDeadlineAt = computeTurnDeadline(state.settings, now);
          }
        }

        state.version += 1;
      }

      target.isConnected = false;
      if (target.socketId) {
        this.socketToSeat.delete(target.socketId);
        target.socketId = null;
      }
      if (
        !target.isBot &&
        target.clientIp &&
        target.clientIp !== 'unknown' &&
        !record.kickedIps.includes(target.clientIp)
      ) {
        record.kickedIps.push(target.clientIp);
      }

      this.clearSeatDisconnectTimer(record.roomCode, target.id);
      record.updatedAt = now;
      this.persistence.saveRoom(record, true);
      return {
        ok: true,
        data: {
          snapshot: this.toSnapshot(record),
          kickedSocketId,
        },
      };
    }

    if (record.status !== 'LOBBY') {
      return { ok: false, code: 'INVALID_PHASE', error: 'Players can only be removed before the game starts.' };
    }

    const idx = record.players.findIndex((p) => p.id === targetPlayerId);
    if (idx === -1) {
      return { ok: false, code: 'PLAYER_NOT_FOUND', error: 'Player not found in lobby.' };
    }

    const [removed] = record.players.splice(idx, 1);
    if (!removed) {
      return { ok: false, code: 'PLAYER_NOT_FOUND', error: 'Player not found.' };
    }

    this.clearSeatDisconnectTimer(record.roomCode, removed.id);
    if (removed.socketId) {
      this.socketToSeat.delete(removed.socketId);
    }
    if (
      !removed.isBot &&
      removed.clientIp &&
      removed.clientIp !== 'unknown' &&
      !record.kickedIps.includes(removed.clientIp)
    ) {
      record.kickedIps.push(removed.clientIp);
    }

    record.updatedAt = Date.now();
    this.appendSystemChat(record, `${removed.nickname} was removed by the host.`);
    this.persistence.saveRoom(record, true);

    return {
      ok: true,
      data: {
        snapshot: this.toSnapshot(record),
        kickedSocketId: removed.socketId,
      },
    };
  }

  leaveRoom(
    roomCode: string,
    playerId: string,
    sessionToken: string,
  ): RoomOperationResult<{ roomDeleted: boolean; snapshot: PrivateRoomSnapshot | null }> {
    const auth = this.authenticateSeat(roomCode, playerId, sessionToken);
    if (!auth.ok) return auth;

    const { record, seat } = auth.data;
    if (seat.socketId) {
      this.socketToSeat.delete(seat.socketId);
    }
    this.clearSeatDisconnectTimer(record.roomCode, seat.id);

    if (record.status === 'LOBBY' || record.status === 'MATCH_SETUP') {
      record.players = record.players.filter((p) => p.id !== seat.id);
      const remainingHumans = record.players.filter((p) => !p.isBot);
      if (
        remainingHumans.length === 0 ||
        (record.status === 'MATCH_SETUP' && record.players.length < MIN_PLAYERS)
      ) {
        this.deleteRoomInternal(record.roomCode);
        return { ok: true, data: { roomDeleted: true, snapshot: null } };
      }

      if (seat.isHost) {
        this.promoteNextHost(record);
      }

      record.updatedAt = Date.now();
      this.appendSystemChat(record, `${seat.nickname} left the room.`);
      this.persistence.saveRoom(record, true);
      return { ok: true, data: { roomDeleted: false, snapshot: this.toSnapshot(record) } };
    }

    seat.isConnected = false;
    seat.socketId = null;
    if (record.gameState && record.gameState.players[seat.id]) {
      record.gameState.players[seat.id]!.isConnected = false;
    }

    if (seat.isHost) {
      this.promoteNextHost(record);
    }

    record.updatedAt = Date.now();
    this.persistence.saveRoom(record);
    return { ok: true, data: { roomDeleted: false, snapshot: this.toSnapshot(record) } };
  }

  cancelMatchSetupRoom(roomCode: string, reason?: string): void {
    const code = roomCode.toUpperCase();
    const record = this.rooms.get(code);
    if (!record || record.status !== 'MATCH_SETUP') return;

    for (const seat of record.players) {
      if (seat.socketId) {
        this.socketToSeat.delete(seat.socketId);
      }
      this.clearSeatDisconnectTimer(code, seat.id);
    }
    this.logger.info('Cancelled Quick Match setup room', { roomCode: code, reason });
    this.deleteRoomInternal(code);
  }

  returnToLobby(
    roomCode: string,
    playerId: string,
    sessionToken: string,
  ): RoomOperationResult<PrivateRoomSnapshot> {
    const auth = this.authenticateSeat(roomCode, playerId, sessionToken);
    if (!auth.ok) return auth;

    const { record, seat } = auth.data;
    if (!seat.isHost) {
      return { ok: false, code: 'FORBIDDEN', error: 'Only the host can return the room to lobby.' };
    }
    if (record.status !== 'FINISHED') {
      return { ok: false, code: 'INVALID_PHASE', error: 'Game has not finished yet.' };
    }

    record.status = 'LOBBY';
    record.gameState = null;
    record.setupDeadlineAt = null;
    if (record.visibility !== 'PUBLIC_MATCH') {
      record.isLocked = false;
    }
    for (const p of record.players) {
      p.isReady = p.isHost || Boolean(p.isBot);
    }
    record.updatedAt = Date.now();
    this.appendSystemChat(record, 'Host returned the room to the lobby for a rematch.');
    this.persistence.saveRoom(record, true);

    return { ok: true, data: this.toSnapshot(record) };
  }

  addChatMessage(
    roomCode: string,
    playerId: string,
    sessionToken: string,
    text: string,
    channel: ChatChannel = 'ALL',
  ): RoomOperationResult<ChatMessage> {
    const auth = this.authenticateSeat(roomCode, playerId, sessionToken);
    if (!auth.ok) return auth;

    const { record, seat } = auth.data;
    let resolvedChannel: ChatChannel = 'ALL';
    let resolvedTeamId: string | null = null;

    if (channel === 'TEAM') {
      if (record.settings.gameMode !== 'TEAM') {
        return {
          ok: false,
          code: 'INVALID_MODE',
          error: 'Team Chat is only available in Team Mode.',
        };
      }
      const effectiveTeamId =
        record.gameState?.players[seat.id]?.teamId ?? seat.teamId ?? null;
      if (!effectiveTeamId) {
        return {
          ok: false,
          code: 'NO_TEAM_ASSIGNED',
          error: 'You must be assigned to a team to use Team Chat.',
        };
      }
      resolvedChannel = 'TEAM';
      resolvedTeamId = effectiveTeamId;
    }

    const message: ChatMessage = {
      id: generateSecureId('msg'),
      roomCode: record.roomCode,
      senderId: seat.id,
      senderName: seat.nickname,
      senderColor: seat.color,
      text: text.trim(),
      timestamp: Date.now(),
      channel: resolvedChannel,
      teamId: resolvedTeamId,
    };

    record.chat.push(message);
    if (record.chat.length > MAX_CHAT_HISTORY) {
      record.chat.splice(0, record.chat.length - MAX_CHAT_HISTORY);
    }
    record.updatedAt = Date.now();
    this.persistence.saveRoom(record);

    return { ok: true, data: message };
  }

  setRoomGameState(
    roomCode: string,
    gameState: GameState,
    options: { immediateSave?: boolean } = {},
  ): PrivateRoomSnapshot | null {
    const record = this.rooms.get(roomCode.toUpperCase());
    if (!record) return null;

    const concluded =
      gameState.phase === 'GAME_OVER' && record.status === 'IN_GAME' && gameState.winnerId !== null;

    record.gameState = gameState;
    record.setupDeadlineAt = null;
    record.status = gameState.phase === 'GAME_OVER' ? 'FINISHED' : 'IN_GAME';
    record.updatedAt = Date.now();
    this.persistence.saveRoom(record, options.immediateSave ?? false);

    if (concluded) {
      this.hooks.onMatchConcluded?.(record.roomCode, record, gameState);
    }

    return this.toSnapshot(record);
  }

  canStartGame(
    roomCode: string,
    playerId: string,
    sessionToken: string,
  ): RoomOperationResult<ServerRoomRecord> {
    const auth = this.authenticateSeat(roomCode, playerId, sessionToken);
    if (!auth.ok) return auth;

    const { record, seat } = auth.data;
    if (!seat.isHost) {
      return { ok: false, code: 'FORBIDDEN', error: 'Only the host can start the game.' };
    }
    if (record.status !== 'LOBBY' && record.status !== 'MATCH_SETUP') {
      return { ok: false, code: 'INVALID_PHASE', error: 'Game already started.' };
    }
    if (record.players.length < MIN_PLAYERS) {
      return {
        ok: false,
        code: 'NOT_ENOUGH_PLAYERS',
        error: `At least ${MIN_PLAYERS} players (friends or AI bots) are required to start.`,
      };
    }
    const notReady = record.players.filter((p) => !p.isHost && !p.isBot && !p.isReady);
    if (notReady.length > 0) {
      return {
        ok: false,
        code: 'PLAYERS_NOT_READY',
        error: `Waiting for ${notReady.map((p) => p.nickname).join(', ')} to click Ready.`,
      };
    }

    if (record.settings.gameMode === 'TEAM') {
      const unassignedCount = record.players.filter((p) => !p.teamId).length;
      if (unassignedCount === 0) {
        const distinctTeams = new Set(record.players.map((p) => p.teamId).filter(Boolean));
        if (distinctTeams.size < 2) {
          return {
            ok: false,
            code: 'INVALID_TEAMS',
            error: 'Assign players to at least 2 different teams before starting Team Mode.',
          };
        }
      }
    }

    return { ok: true, data: record };
  }

  handleSocketDisconnect(
    socketId: string,
  ): { roomCode: string; roomDeleted: boolean; snapshot: PrivateRoomSnapshot | null } | null {
    const binding = this.socketToSeat.get(socketId);
    if (!binding) return null;
    this.socketToSeat.delete(socketId);

    const record = this.rooms.get(binding.roomCode);
    if (!record) return null;

    const seat = record.players.find((p) => p.id === binding.playerId);
    if (!seat || seat.isBot || seat.socketId !== socketId) return null;

    seat.isConnected = false;
    seat.socketId = null;
    seat.lastSeenAt = Date.now();

    if (record.gameState && record.gameState.players[seat.id]) {
      record.gameState.players[seat.id]!.isConnected = false;
    }

    if (record.status === 'MATCH_SETUP') {
      record.players = record.players.filter((p) => p.id !== seat.id);
      const remainingHumans = record.players.filter((p) => !p.isBot);
      if (remainingHumans.length === 0 || record.players.length < MIN_PLAYERS) {
        this.deleteRoomInternal(record.roomCode);
        return { roomCode: record.roomCode, roomDeleted: true, snapshot: null };
      }
      if (seat.isHost) {
        this.promoteNextHost(record);
      }
      record.updatedAt = Date.now();
      this.appendSystemChat(record, `${seat.nickname} disconnected during Quick Match setup.`);
      this.persistence.saveRoom(record, true);
      return { roomCode: record.roomCode, roomDeleted: false, snapshot: this.toSnapshot(record) };
    }

    if (record.status === 'LOBBY') {
      const key = `${record.roomCode}:${seat.id}`;
      this.clearSeatDisconnectTimer(record.roomCode, seat.id);
      const timer = setTimeout(() => {
        this.disconnectTimers.delete(key);
        this.evictDisconnectedLobbySeat(record.roomCode, seat.id);
      }, this.config.lobbyDisconnectTtlMs);
      timer.unref();
      this.disconnectTimers.set(key, timer);
    }

    if (seat.isHost) {
      this.scheduleHostMigration(record.roomCode);
    }

    record.updatedAt = Date.now();
    this.persistence.saveRoom(record);
    return { roomCode: record.roomCode, roomDeleted: false, snapshot: this.toSnapshot(record) };
  }

  /**
   * Produces a client-safe GameState. For PUBLIC_MATCH rooms, bot flags are masked
   * so backfill bots appear seamlessly as normal online players without any BOT badge.
   */
  sanitizeGameStateForClient(
    record: ServerRoomRecord,
    gameState: GameState,
    serverNow = Date.now(),
  ): ClientGameState {
    const sanitized = sanitizeGameState(gameState, serverNow);
    if (record.visibility !== 'PUBLIC_MATCH') {
      return sanitized;
    }

    const maskedPlayers: ClientGameState['players'] = {};
    for (const [pid, player] of Object.entries(sanitized.players)) {
      maskedPlayers[pid] = {
        ...player,
        isBot: false,
        botDifficulty: null,
      };
    }

    return {
      ...sanitized,
      players: maskedPlayers,
    };
  }

  /**
   * Builds a client-safe room snapshot.
   * When `viewerPlayerId` is provided, includes private TEAM chat belonging to that player's team.
   * When omitted (room-wide broadcasts), private TEAM messages are stripped so opponents never receive them.
   */
  toSnapshot(record: ServerRoomRecord, viewerPlayerId?: string): PrivateRoomSnapshot {
    const serverNow = Date.now();
    const hideBotIdentity = record.visibility === 'PUBLIC_MATCH';
    const players: LobbyPlayer[] = record.players.map((seat) => ({
      id: seat.id,
      nickname: seat.nickname,
      color: seat.color,
      tokenEmoji: seat.tokenEmoji,
      isHost: seat.isHost,
      isReady: seat.isReady,
      isConnected: seat.isConnected,
      isBot: hideBotIdentity ? false : Boolean(seat.isBot),
      botDifficulty: hideBotIdentity ? null : seat.isBot ? (seat.botDifficulty ?? 'MEDIUM') : null,
      teamId: record.gameState?.players[seat.id]?.teamId ?? seat.teamId ?? null,
      joinedAt: seat.joinedAt,
    }));

    const viewerSeat = viewerPlayerId
      ? record.players.find((p) => p.id === viewerPlayerId)
      : undefined;
    const viewerTeamId =
      (viewerPlayerId ? record.gameState?.players[viewerPlayerId]?.teamId : null) ??
      viewerSeat?.teamId ??
      null;

    const visibleChat = record.chat.filter((msg) => {
      if (msg.channel !== 'TEAM') return true;
      return Boolean(viewerTeamId && msg.teamId === viewerTeamId);
    });

    return {
      roomCode: record.roomCode,
      status: record.status,
      visibility: record.visibility ?? 'PRIVATE',
      isLocked: record.isLocked,
      hostId: record.hostId,
      settings: { ...record.settings },
      players,
      chat: visibleChat,
      gameState: record.gameState
        ? this.sanitizeGameStateForClient(record, record.gameState, serverNow)
        : null,
      setupDeadlineAt: record.setupDeadlineAt ?? null,
      serverNow,
      createdAt: record.createdAt,
    };
  }

  private pickBalancedTeamId(record: ServerRoomRecord): string {
    const defaultPool = [TEAM_PRESETS[0]!.id, TEAM_PRESETS[1]!.id];
    const counts = new Map<string, number>();
    for (const id of defaultPool) counts.set(id, 0);
    for (const p of record.players) {
      if (p.teamId) {
        counts.set(p.teamId, (counts.get(p.teamId) ?? 0) + 1);
      }
    }
    let bestTeam = defaultPool[0]!;
    let bestCount = counts.get(bestTeam) ?? 0;
    for (const [tid, count] of counts.entries()) {
      if (count < bestCount) {
        bestTeam = tid;
        bestCount = count;
      }
    }
    return bestTeam;
  }

  private buildBotSeat(
    record: ServerRoomRecord,
    difficulty: BotDifficulty,
    customNickname: string | undefined,
    now: number,
  ): ServerPlayerSeat {
    const usedNames = new Set(record.players.map((p) => p.nickname.toLowerCase()));
    let nickname = customNickname?.trim() || '';
    if (!nickname || usedNames.has(nickname.toLowerCase())) {
      nickname =
        DEFAULT_BOT_NAMES.find((candidate) => !usedNames.has(candidate.toLowerCase())) ??
        `Bot ${record.players.filter((p) => p.isBot).length + 1}`;
    }

    const usedColors = new Set(record.players.map((p) => p.color.toLowerCase()));
    const color =
      PLAYER_COLOR_PRESETS.find((c) => !usedColors.has(c.hex.toLowerCase()))?.hex ??
      PLAYER_COLOR_PRESETS[record.players.length % PLAYER_COLOR_PRESETS.length]!.hex;

    const usedEmojis = new Set(record.players.map((p) => p.tokenEmoji));
    const tokenEmoji =
      BOT_TOKEN_EMOJIS.find((e) => !usedEmojis.has(e)) ??
      FALLBACK_EMOJI_FOR_ROOM(record, usedEmojis);

    return {
      id: generateSecureId('bot'),
      nickname,
      color,
      tokenEmoji,
      userId: null,
      isHost: false,
      isReady: true,
      isConnected: true,
      isBot: true,
      botDifficulty: difficulty,
      teamId: record.settings.gameMode === 'TEAM' ? this.pickBalancedTeamId(record) : null,
      joinedAt: now,
      lastSeenAt: now,
      tokenHash: '',
      socketId: null,
      clientIp: 'bot',
    };
  }

  private evictDisconnectedLobbySeat(roomCode: string, playerId: string): void {
    const record = this.rooms.get(roomCode);
    if (!record || record.status !== 'LOBBY') return;

    const seat = record.players.find((p) => p.id === playerId);
    if (!seat || seat.isBot || seat.isConnected) return;

    record.players = record.players.filter((p) => p.id !== playerId);
    const remainingHumans = record.players.filter((p) => !p.isBot);
    if (remainingHumans.length === 0) {
      this.deleteRoomInternal(roomCode);
      return;
    }

    if (seat.isHost) {
      this.promoteNextHost(record);
    }

    record.updatedAt = Date.now();
    this.appendSystemChat(record, `${seat.nickname} timed out while disconnected.`);
    this.persistence.saveRoom(record, true);
    this.hooks.onRoomUpdated?.(roomCode, this.toSnapshot(record));
  }

  private scheduleHostMigration(roomCode: string): void {
    this.clearHostMigrationTimer(roomCode);
    const timer = setTimeout(() => {
      this.hostMigrationTimers.delete(roomCode);
      const record = this.rooms.get(roomCode);
      if (!record) return;
      const currentHost = record.players.find((p) => p.id === record.hostId);
      if (currentHost && currentHost.isConnected) return;
      if (this.promoteNextHost(record)) {
        this.persistence.saveRoom(record, true);
        this.hooks.onRoomUpdated?.(roomCode, this.toSnapshot(record));
      }
    }, this.config.hostMigrationTtlMs);
    timer.unref();
    this.hostMigrationTimers.set(roomCode, timer);
  }

  private promoteNextHost(record: ServerRoomRecord): boolean {
    const connectedHuman = record.players.find(
      (p) => !p.isBot && p.isConnected && p.id !== record.hostId,
    );
    const fallbackHuman = record.players.find((p) => !p.isBot && p.id !== record.hostId);
    const nextHost = connectedHuman ?? fallbackHuman;
    if (!nextHost) return false;

    for (const p of record.players) {
      p.isHost = p.id === nextHost.id;
    }
    nextHost.isReady = true;
    record.hostId = nextHost.id;
    this.appendSystemChat(record, `Host privileges transferred to ${nextHost.nickname}.`);
    return true;
  }

  private clearSeatDisconnectTimer(roomCode: string, playerId: string): void {
    const key = `${roomCode}:${playerId}`;
    const timer = this.disconnectTimers.get(key);
    if (timer) {
      clearTimeout(timer);
      this.disconnectTimers.delete(key);
    }
  }

  private clearHostMigrationTimer(roomCode: string): void {
    const timer = this.hostMigrationTimers.get(roomCode);
    if (timer) {
      clearTimeout(timer);
      this.hostMigrationTimers.delete(roomCode);
    }
  }

  private appendSystemChat(record: ServerRoomRecord, text: string): void {
    record.chat.push({
      id: generateSecureId('msg'),
      roomCode: record.roomCode,
      senderId: 'system',
      senderName: 'System',
      senderColor: '#a78bfa',
      text,
      timestamp: Date.now(),
      isSystem: true,
      channel: 'ALL',
    });
    if (record.chat.length > MAX_CHAT_HISTORY) {
      record.chat.splice(0, record.chat.length - MAX_CHAT_HISTORY);
    }
  }

  private deleteRoomInternal(roomCode: string): void {
    this.clearHostMigrationTimer(roomCode);
    this.rooms.delete(roomCode);
    void this.persistence.deleteRoom(roomCode);
  }

  private isRecordExpired(record: ServerRoomRecord, now: number): boolean {
    const age = now - record.updatedAt;
    if (record.status === 'FINISHED') return age > this.config.finishedRoomTtlMs;
    if (record.status === 'LOBBY' || record.status === 'MATCH_SETUP') return age > this.config.idleLobbyTtlMs;
    return age > this.config.idleGameTtlMs;
  }

  private async sweepExpiredRooms(): Promise<void> {
    const now = Date.now();
    for (const [roomCode, record] of this.rooms.entries()) {
      const hasConnectedHuman = record.players.some((p) => !p.isBot && p.isConnected);
      if (!hasConnectedHuman && this.isRecordExpired(record, now)) {
        this.deleteRoomInternal(roomCode);
        this.logger.info('Swept expired room', { roomCode });
      }
    }
  }
}
