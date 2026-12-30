import {
  applyGameAction,
  checkVictoryCondition,
  computeRankings,
  createInitialGameState,
  MIN_PLAYERS,
  reconcileBankSupply,
  resolveAuctionTimeout,
  resolveTurnTimeout,
  type ChatMessage,
  type ClientToServerEvents,
  type GameAction,
  type GameState,
  type PlayerGameState,
  type ServerToClientEvents,
} from '@capitalloop/shared';
import type { Server } from 'socket.io';
import { BotRunner, type BotActionExecutor } from '../bots/botRunner';
import { BotSocialManager } from '../bots/botSocialManager';
import type { RoomManager, RoomOperationResult } from '../rooms/roomManager';
import type { ServerRoomRecord } from '../rooms/roomTypes';
import { createCryptoRng } from '../security/codeGenerator';
import type { Logger } from '../services/logger';
import { GameTimerManager } from './timerManager';

export const QUICK_MATCH_SETUP_TIMEOUT_MS = 45_000;

interface MissedTurnDecision {
  removedPlayerId: string | null;
  removedPlayerName: string | null;
  reason: string;
}

function resetMissedTurnCounter(state: GameState, playerId: string): void {
  const player = state.players[playerId];
  if (player && player.consecutiveMissedTurns !== 0) {
    player.consecutiveMissedTurns = 0;
  }
}

function incrementMissedTurns(
  state: GameState,
  playerId: string,
  threshold: number,
): MissedTurnDecision {
  const player = state.players[playerId];
  if (!player || threshold <= 0) {
    return { removedPlayerId: null, removedPlayerName: null, reason: '' };
  }
  player.consecutiveMissedTurns = (player.consecutiveMissedTurns ?? 0) + 1;
  if (player.consecutiveMissedTurns < threshold) {
    return { removedPlayerId: null, removedPlayerName: null, reason: '' };
  }

  player.autoRemoved = true;
  if (!player.isBankrupt) {
    const activeBankrupts = Object.values(state.players).filter((p) => p.isBankrupt).length;
    player.isBankrupt = true;
    player.bankruptOrder = activeBankrupts + 1;
  }
  player.consecutiveMissedTurns = 0;

  return {
    removedPlayerId: playerId,
    removedPlayerName: player.nickname,
    reason: `Removed after ${threshold} consecutive missed turns (idle / disconnected).`,
  };
}

export class GameController {
  private readonly rng = createCryptoRng();
  private readonly timerManager = new GameTimerManager();
  private readonly botRunner: BotRunner;
  private readonly botSocialManager: BotSocialManager;
  private readonly activeRoomLocks = new Set<string>();
  private readonly setupTimers = new Map<string, NodeJS.Timeout>();
  private readonly botExecutor: BotActionExecutor;

  constructor(
    private readonly io: Server<ClientToServerEvents, ServerToClientEvents>,
    private readonly roomManager: RoomManager,
    private readonly logger: Logger,
  ) {
    this.botRunner = new BotRunner(logger);
    this.botSocialManager = new BotSocialManager(io, roomManager);
    this.botExecutor = {
      getGameState: (code) => {
        const rec = this.roomManager.getRoomRecord(code);
        return rec && rec.status === 'IN_GAME' ? rec.gameState : null;
      },
      executeBotAction: (code, botId, action) => this.handleBotAction(code, botId, action),
    };
  }

  restoreActiveTimers(): void {
    // Timers and bots for restored rooms are re-armed when any human seat reconnects
  }

  handleHumanChatMessage(roomCode: string, message: ChatMessage): void {
    this.botSocialManager.onHumanChatMessage(roomCode, message);
  }

  scheduleQuickMatchSetupTimeout(roomCode: string, durationMs = QUICK_MATCH_SETUP_TIMEOUT_MS): void {
    const code = roomCode.toUpperCase();
    this.clearQuickMatchSetupTimeout(code);

    const record = this.roomManager.getRoomRecord(code);
    if (!record || record.status !== 'MATCH_SETUP') return;

    const delayMs = record.setupDeadlineAt
      ? Math.max(1000, record.setupDeadlineAt - Date.now())
      : durationMs;

    const timer = setTimeout(() => {
      this.setupTimers.delete(code);
      this.handleQuickMatchSetupTimeout(code);
    }, delayMs);
    timer.unref();
    this.setupTimers.set(code, timer);
  }

  clearQuickMatchSetupTimeout(roomCode: string): void {
    const code = roomCode.toUpperCase();
    const existing = this.setupTimers.get(code);
    if (existing) {
      clearTimeout(existing);
      this.setupTimers.delete(code);
    }
  }

  syncTimersForRoom(roomCode: string): void {
    const code = roomCode.toUpperCase();
    const record = this.roomManager.getRoomRecord(code);
    const state = record?.gameState ?? null;

    this.timerManager.syncRoomTimers(code, state, {
      onTurnTimeout: (rc) => this.handleTurnTimeout(rc),
      onAuctionTimeout: (rc) => this.handleAuctionTimeout(rc),
    });

    if (record?.status === 'IN_GAME' && state && state.phase !== 'GAME_OVER') {
      this.botRunner.scheduleForRoom(code, this.botExecutor);
    } else {
      this.botRunner.clearRoom(code);
    }
  }

  startGame(
    roomCode: string,
    playerId: string,
    sessionToken: string,
  ): RoomOperationResult<{ started: true }> {
    const check = this.roomManager.canStartGame(roomCode, playerId, sessionToken);
    if (!check.ok) {
      return check;
    }

    this.clearQuickMatchSetupTimeout(check.data.roomCode);
    return this.initializeAndBroadcastMatch(check.data);
  }

  startMatchedGame(roomCode: string): RoomOperationResult<{ started: true }> {
    const code = roomCode.toUpperCase();
    this.clearQuickMatchSetupTimeout(code);

    const record = this.roomManager.getRoomRecord(code);
    if (!record) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Match room not found.' };
    }
    if (record.status !== 'LOBBY' && record.status !== 'MATCH_SETUP') {
      return { ok: false, code: 'INVALID_PHASE', error: 'Match already started.' };
    }
    if (record.players.length < MIN_PLAYERS) {
      return { ok: false, code: 'NOT_ENOUGH_PLAYERS', error: 'Not enough players to start match.' };
    }
    return this.initializeAndBroadcastMatch(record);
  }

  handleAction(
    roomCode: string,
    playerId: string,
    sessionToken: string,
    action: GameAction,
  ): RoomOperationResult<{ version: number }> {
    const auth = this.roomManager.authenticateSeat(roomCode, playerId, sessionToken);
    if (!auth.ok) {
      return auth;
    }

    const { record } = auth.data;
    return this.runAuthoritativeAction(record.roomCode, playerId, action, /*playerInitiated*/ true);
  }

  handleBotAction(roomCode: string, botId: string, action: GameAction): boolean {
    const record = this.roomManager.getRoomRecord(roomCode);
    if (!record || record.status !== 'IN_GAME' || !record.gameState) {
      return false;
    }
    const seat = record.players.find((p) => p.id === botId && p.isBot);
    if (!seat) {
      return false;
    }

    const res = this.runAuthoritativeAction(record.roomCode, botId, action, /*playerInitiated*/ true);
    return res.ok;
  }

  handleReturnToLobby(
    roomCode: string,
    playerId: string,
    sessionToken: string,
  ): RoomOperationResult<{ returned: true }> {
    const res = this.roomManager.returnToLobby(roomCode, playerId, sessionToken);
    if (!res.ok) return res;

    const code = roomCode.toUpperCase();
    this.timerManager.clearRoomTimers(code);
    this.clearQuickMatchSetupTimeout(code);
    this.botRunner.clearRoom(code);
    this.botSocialManager.clearRoom(code);
    this.io.to(code).emit('room:state', res.data);
    return { ok: true, data: { returned: true } };
  }

  shutdown(): void {
    this.timerManager.clearAll();
    this.botRunner.clearAll();
    this.botSocialManager.shutdown();
    for (const timer of this.setupTimers.values()) {
      clearTimeout(timer);
    }
    this.setupTimers.clear();
    this.activeRoomLocks.clear();
  }

  private handleQuickMatchSetupTimeout(roomCode: string): void {
    const record = this.roomManager.getRoomRecord(roomCode);
    if (!record || record.status !== 'MATCH_SETUP') return;

    const connectedHumans = record.players.filter((p) => !p.isBot && p.isConnected);
    if (record.players.length < MIN_PLAYERS || connectedHumans.length === 0) {
      this.roomManager.cancelMatchSetupRoom(
        roomCode,
        'Quick Match cancelled because players left during setup.',
      );
      this.io.to(roomCode).emit('room:kicked', {
        roomCode,
        reason: 'Quick Match setup timed out without enough players.',
      });
      return;
    }

    for (const seat of record.players) {
      seat.isReady = true;
    }
    record.setupDeadlineAt = null;
    this.initializeAndBroadcastMatch(record);
  }

  private initializeAndBroadcastMatch(
    record: ServerRoomRecord,
  ): RoomOperationResult<{ started: true }> {
    record.setupDeadlineAt = null;
    const initialState = createInitialGameState({
      roomCode: record.roomCode,
      settings: record.settings,
      players: record.players.map((seat) => ({
        id: seat.id,
        nickname: seat.nickname,
        color: seat.color,
        tokenEmoji: seat.tokenEmoji,
        isConnected: seat.isConnected,
        isBot: Boolean(seat.isBot),
        botDifficulty: seat.isBot ? (seat.botDifficulty ?? 'MEDIUM') : null,
        teamId: seat.teamId ?? null,
      })),
      rng: this.rng,
    });

    if (record.settings.gameMode === 'TEAM') {
      for (const seat of record.players) {
        seat.teamId = initialState.players[seat.id]?.teamId ?? seat.teamId ?? null;
      }
    }

    const snapshot = this.roomManager.setRoomGameState(record.roomCode, initialState, {
      immediateSave: true,
    });
    if (!snapshot) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Room disappeared while starting game.' };
    }

    this.io.to(record.roomCode).emit('room:state', snapshot);
    this.syncTimersForRoom(record.roomCode);
    this.botSocialManager.onMatchStarted(record.roomCode);

    const botCount = record.players.filter((p) => p.isBot).length;
    this.logger.info('Game started', {
      roomCode: record.roomCode,
      visibility: record.visibility ?? 'PRIVATE',
      players: record.players.length,
      bots: botCount,
      mapId: record.settings.mapId,
      gameMode: record.settings.gameMode,
      teams: initialState.teams.length,
    });

    return { ok: true, data: { started: true } };
  }

  private runAuthoritativeAction(
    roomCode: string,
    actorId: string,
    action: GameAction,
    playerInitiated: boolean,
  ): RoomOperationResult<{ version: number }> {
    const code = roomCode.toUpperCase();
    if (this.activeRoomLocks.has(code)) {
      return {
        ok: false,
        code: 'CONCURRENT_ACTION',
        error: 'Another action is currently processing. Please try again.',
      };
    }

    this.activeRoomLocks.add(code);
    try {
      const record = this.roomManager.getRoomRecord(code);
      if (!record || record.status !== 'IN_GAME' || !record.gameState) {
        return { ok: false, code: 'INVALID_PHASE', error: 'No active game in this room.' };
      }

      const beforeState = record.gameState;
      const beforeTurn = beforeState.turnNumber;
      const currentPlayerIdBefore = beforeState.turnOrder[beforeState.currentPlayerIndex] ?? '';

      const result = applyGameAction(beforeState, actorId, action, this.rng);
      if (!result.ok) {
        return { ok: false, code: result.code, error: result.error };
      }

      reconcileBankSupply(result.state);

      if (playerInitiated) {
        resetMissedTurnCounter(result.state, actorId);
        if (result.state.turnNumber !== beforeTurn) {
          resetMissedTurnCounter(result.state, currentPlayerIdBefore);
        }
      }

      const immediateSave =
        result.state.phase === 'GAME_OVER' ||
        action.type === 'END_TURN' ||
        action.type === 'ACCEPT_TRADE' ||
        action.type === 'DECLARE_BANKRUPTCY';

      const snapshot = this.roomManager.setRoomGameState(code, result.state, {
        immediateSave,
      });
      if (!snapshot) {
        return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Room no longer exists.' };
      }

      const serverNow = Date.now();
      this.io.to(code).emit('game:state', {
        roomCode: code,
        gameState: this.roomManager.sanitizeGameStateForClient(record, result.state, serverNow),
        events: result.events,
        serverNow,
      });

      if (result.state.phase === 'GAME_OVER') {
        this.io.to(code).emit('room:state', snapshot);
      }

      this.syncTimersForRoom(code);
      this.botSocialManager.onGameEvents(code, result.state, result.events);
      return { ok: true, data: { version: result.state.version } };
    } finally {
      this.activeRoomLocks.delete(code);
    }
  }

  private handleTurnTimeout(roomCode: string): void {
    const code = roomCode.toUpperCase();
    if (this.activeRoomLocks.has(code)) {
      const retry = setTimeout(() => this.handleTurnTimeout(code), 150);
      retry.unref();
      return;
    }

    this.activeRoomLocks.add(code);
    try {
      const record = this.roomManager.getRoomRecord(code);
      if (!record || record.status !== 'IN_GAME' || !record.gameState) return;

      const beforeState = record.gameState;
      const beforeTurn = beforeState.turnNumber;
      const beforePlayerIndex = beforeState.currentPlayerIndex;
      const timedOutPlayerId = beforeState.turnOrder[beforePlayerIndex] ?? '';

      const result = resolveTurnTimeout(beforeState, this.rng);
      if (!result.ok) return;

      reconcileBankSupply(result.state);

      const turnAdvanced =
        result.state.turnNumber !== beforeTurn ||
        result.state.currentPlayerIndex !== beforePlayerIndex;

      let removedPlayerId: string | null = null;
      let removedPlayerName: string | null = null;
      let removalReason = '';
      if (turnAdvanced) {
        const threshold = result.state.settings.autoRemoveMissedTurns ?? 0;
        const decision = incrementMissedTurns(result.state, timedOutPlayerId, threshold);
        removedPlayerId = decision.removedPlayerId;
        removedPlayerName = decision.removedPlayerName;
        removalReason = decision.reason;
        if (removedPlayerId) {
          result.events.push({
            type: 'TURN_TIMEOUT',
            playerId: removedPlayerId,
            phase: result.state.phase,
          });
          result.state.log.push({
            id: this.rng.nextId('log'),
            timestamp: this.rng.now(),
            type: 'SYSTEM',
            message: `${removedPlayerName} was removed after missing ${threshold} consecutive turns.`,
            actorId: removedPlayerId,
          });

          const victory = checkVictoryCondition(result.state);
          if (victory.isGameOver && result.state.phase !== 'GAME_OVER') {
            result.state.phase = 'GAME_OVER';
            result.state.winnerId = victory.winnerId;
            result.state.winnerTeamId = victory.winnerTeamId;
            result.state.finishedAt = this.rng.now();
            result.state.turnDeadlineAt = null;
            result.state.rankings = computeRankings(result.state);
            if (victory.winnerId) {
              result.events.push({ type: 'GAME_FINISHED', winnerId: victory.winnerId });
            }
          }
        }
      }

      const snapshot = this.roomManager.setRoomGameState(code, result.state, {
        immediateSave: true,
      });
      if (!snapshot) return;

      const serverNow = Date.now();
      this.io.to(code).emit('game:state', {
        roomCode: code,
        gameState: this.roomManager.sanitizeGameStateForClient(record, result.state, serverNow),
        events: result.events,
        serverNow,
      });

      if (removedPlayerId) {
        this.io.to(code).emit('room:error', {
          code: 'AUTO_REMOVED_MISSED_TURNS',
          error: `${removedPlayerName} was removed for missing ${result.state.settings.autoRemoveMissedTurns} consecutive turns.`,
        });
        this.logger.info('Auto-removed player after missed turns', {
          roomCode: code,
          playerId: removedPlayerId,
          reason: removalReason,
        });
      }

      if (result.state.phase === 'GAME_OVER') {
        this.io.to(code).emit('room:state', snapshot);
      }

      this.syncTimersForRoom(code);
      this.botSocialManager.onGameEvents(code, result.state, result.events);
    } finally {
      this.activeRoomLocks.delete(code);
    }
  }

  private handleAuctionTimeout(roomCode: string): void {
    const code = roomCode.toUpperCase();
    if (this.activeRoomLocks.has(code)) {
      const retry = setTimeout(() => this.handleAuctionTimeout(code), 150);
      retry.unref();
      return;
    }

    this.activeRoomLocks.add(code);
    try {
      const record = this.roomManager.getRoomRecord(code);
      if (!record || record.status !== 'IN_GAME' || !record.gameState) return;

      const result = resolveAuctionTimeout(record.gameState, this.rng);
      if (!result.ok) return;

      const snapshot = this.roomManager.setRoomGameState(code, result.state, {
        immediateSave: true,
      });
      if (!snapshot) return;

      const serverNow = Date.now();
      this.io.to(code).emit('game:state', {
        roomCode: code,
        gameState: this.roomManager.sanitizeGameStateForClient(record, result.state, serverNow),
        events: result.events,
        serverNow,
      });

      this.syncTimersForRoom(code);
      this.botSocialManager.onGameEvents(code, result.state, result.events);
    } finally {
      this.activeRoomLocks.delete(code);
    }
  }
}

export type { PlayerGameState };
