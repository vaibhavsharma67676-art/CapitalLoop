import type {
  BotDifficulty,
  GameSpeed,
  MapId,
  MatchmakingPreferences,
  MatchmakingStatusPayload,
  RoomSessionCredentials,
} from '@capitalloop/shared';
import type { RoomManager } from './roomManager';

/** Staggered backfill schedule: 1st bot at 10s, 2nd at +8s, 3rd+ at +5s. */
export const DEFAULT_BOT_FILL_DELAYS_MS: readonly number[] = [10_000, 8_000, 5_000];
export const ONLINE_MATCH_BOT_DIFFICULTY: BotDifficulty = 'HARD';

export interface QueueEntry {
  socketId: string;
  clientIp: string;
  nickname: string;
  mapId: MapId;
  gameSpeed: GameSpeed;
  targetPlayers: number;
  preferredColor?: string;
  preferredTokenEmoji?: string;
  userId?: string | null;
  joinedAt: number;
  bucketKey: string;
}

export interface MatchFormedResult {
  roomCode: string;
  hostPlayerId: string;
  hostSessionToken: string;
  assignments: Array<{ socketId: string; credentials: RoomSessionCredentials }>;
}

export interface MatchmakingHooks {
  onQueueUpdated?: (
    updates: Array<{ socketId: string; status: MatchmakingStatusPayload }>,
  ) => void;
  onMatchFormed?: (match: MatchFormedResult) => void;
}

interface MatchmakingBucket {
  bucketKey: string;
  mapId: MapId;
  gameSpeed: GameSpeed;
  targetPlayers: number;
  humanSocketIds: string[];
  botCount: number;
  botTimer: NodeJS.Timeout | null;
}

export type EnqueueOutcome =
  | {
      ok: true;
      matched: false;
      status: MatchmakingStatusPayload;
      bucketSocketIds: string[];
    }
  | {
      ok: true;
      matched: true;
      match: MatchFormedResult;
    }
  | {
      ok: false;
      code: string;
      error: string;
    };

/**
 * Isolated public Quick Match queue.
 * - Matches players strictly by compatible (mapId, gameSpeed, targetPlayers).
 * - Never exposes or interacts with PRIVATE rooms.
 * - Staggers HARD AI bot backfill (10s -> 8s -> 5s) when real players are scarce,
 *   while preserving hybrid human + bot lobbies and clean disconnect/cancel cleanup.
 */
export class MatchmakingManager {
  private readonly entriesBySocket = new Map<string, QueueEntry>();
  private readonly buckets = new Map<string, MatchmakingBucket>();
  private hooks: MatchmakingHooks = {};

  constructor(
    private readonly roomManager: RoomManager,
    private readonly enabled: boolean,
    private readonly botFillDelaysMs: readonly number[] = DEFAULT_BOT_FILL_DELAYS_MS,
  ) {}

  setHooks(hooks: MatchmakingHooks): void {
    this.hooks = hooks;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  getQueueCount(): number {
    return this.entriesBySocket.size;
  }

  enqueue(input: {
    socketId: string;
    clientIp: string;
    prefs: MatchmakingPreferences;
    userId?: string | null;
  }): EnqueueOutcome {
    if (!this.enabled) {
      return {
        ok: false,
        code: 'FEATURE_DISABLED',
        error: 'Public Quick Matchmaking is currently disabled on this server.',
      };
    }

    if (this.roomManager.isSocketInRoom(input.socketId)) {
      return {
        ok: false,
        code: 'ALREADY_IN_ROOM',
        error: 'Leave your current room before searching for a Quick Match.',
      };
    }

    if (this.entriesBySocket.has(input.socketId)) {
      return {
        ok: false,
        code: 'ALREADY_QUEUED',
        error: 'You are already searching for a Quick Match.',
      };
    }

    const targetPlayers = Math.max(2, Math.min(4, Math.floor(input.prefs.targetPlayers)));
    const bucketKey = `${input.prefs.mapId}:${input.prefs.gameSpeed}:${targetPlayers}`;
    const entry: QueueEntry = {
      socketId: input.socketId,
      clientIp: input.clientIp,
      nickname: input.prefs.nickname.trim(),
      mapId: input.prefs.mapId,
      gameSpeed: input.prefs.gameSpeed,
      targetPlayers,
      preferredColor: input.prefs.preferredColor,
      preferredTokenEmoji: input.prefs.preferredTokenEmoji,
      userId: input.userId ?? null,
      joinedAt: Date.now(),
      bucketKey,
    };

    this.entriesBySocket.set(input.socketId, entry);

    let bucket = this.buckets.get(bucketKey);
    if (!bucket) {
      bucket = {
        bucketKey,
        mapId: entry.mapId,
        gameSpeed: entry.gameSpeed,
        targetPlayers,
        humanSocketIds: [],
        botCount: 0,
        botTimer: null,
      };
      this.buckets.set(bucketKey, bucket);
    }

    bucket.humanSocketIds.push(input.socketId);
    const totalCount = bucket.humanSocketIds.length + bucket.botCount;

    if (totalCount >= targetPlayers) {
      return this.finalizeBucketMatch(bucket);
    }

    if (!bucket.botTimer && this.botFillDelaysMs.length > 0) {
      this.scheduleNextBot(bucket);
    }

    return {
      ok: true,
      matched: false,
      status: this.buildStatusForEntry(entry, totalCount),
      bucketSocketIds: [...bucket.humanSocketIds],
    };
  }

  cancel(socketId: string): {
    removed: boolean;
    affectedSocketIds: string[];
    updatedStatus?: MatchmakingStatusPayload;
  } {
    const entry = this.entriesBySocket.get(socketId);
    if (!entry) {
      return { removed: false, affectedSocketIds: [] };
    }

    this.entriesBySocket.delete(socketId);
    const bucket = this.buckets.get(entry.bucketKey);
    if (!bucket) {
      return { removed: true, affectedSocketIds: [] };
    }

    bucket.humanSocketIds = bucket.humanSocketIds.filter((id) => id !== socketId);
    if (bucket.humanSocketIds.length === 0) {
      this.clearBucketTimer(bucket);
      this.buckets.delete(entry.bucketKey);
      return { removed: true, affectedSocketIds: [] };
    }

    const totalCount = bucket.humanSocketIds.length + bucket.botCount;
    const firstRemaining = this.entriesBySocket.get(bucket.humanSocketIds[0]!);
    return {
      removed: true,
      affectedSocketIds: [...bucket.humanSocketIds],
      updatedStatus: firstRemaining
        ? this.buildStatusForEntry(firstRemaining, totalCount)
        : undefined,
    };
  }

  getStatusForSocket(socketId: string): MatchmakingStatusPayload | null {
    const entry = this.entriesBySocket.get(socketId);
    if (!entry) return null;
    const bucket = this.buckets.get(entry.bucketKey);
    const totalCount = bucket ? bucket.humanSocketIds.length + bucket.botCount : 0;
    return this.buildStatusForEntry(entry, totalCount);
  }

  clearAll(): void {
    for (const bucket of this.buckets.values()) {
      this.clearBucketTimer(bucket);
    }
    this.entriesBySocket.clear();
    this.buckets.clear();
  }

  private scheduleNextBot(bucket: MatchmakingBucket): void {
    this.clearBucketTimer(bucket);
    if (
      this.botFillDelaysMs.length === 0 ||
      bucket.humanSocketIds.length === 0 ||
      bucket.humanSocketIds.length + bucket.botCount >= bucket.targetPlayers
    ) {
      return;
    }

    const delayIdx = Math.min(bucket.botCount, this.botFillDelaysMs.length - 1);
    const delayMs = this.botFillDelaysMs[delayIdx] ?? 0;
    if (delayMs <= 0) return;

    bucket.botTimer = setTimeout(() => {
      bucket.botTimer = null;
      this.handleBotFillTick(bucket.bucketKey);
    }, delayMs);
    bucket.botTimer.unref();
  }

  private handleBotFillTick(bucketKey: string): void {
    const bucket = this.buckets.get(bucketKey);
    if (!bucket) return;

    bucket.humanSocketIds = bucket.humanSocketIds.filter((sid) => this.entriesBySocket.has(sid));
    if (bucket.humanSocketIds.length === 0) {
      this.clearBucketTimer(bucket);
      this.buckets.delete(bucketKey);
      return;
    }

    bucket.botCount += 1;
    const totalCount = bucket.humanSocketIds.length + bucket.botCount;

    if (totalCount >= bucket.targetPlayers) {
      const outcome = this.finalizeBucketMatch(bucket);
      if (outcome.ok && outcome.matched) {
        this.hooks.onMatchFormed?.(outcome.match);
      }
      return;
    }

    const updates: Array<{ socketId: string; status: MatchmakingStatusPayload }> = [];
    for (const sid of bucket.humanSocketIds) {
      const entry = this.entriesBySocket.get(sid);
      if (entry) {
        updates.push({
          socketId: sid,
          status: this.buildStatusForEntry(entry, totalCount),
        });
      }
    }
    if (updates.length > 0) {
      this.hooks.onQueueUpdated?.(updates);
    }

    this.scheduleNextBot(bucket);
  }

  private finalizeBucketMatch(bucket: MatchmakingBucket): EnqueueOutcome {
    this.clearBucketTimer(bucket);

    const matchedIds = bucket.humanSocketIds.splice(0, bucket.targetPlayers);
    const matchedEntries: QueueEntry[] = [];
    for (const sid of matchedIds) {
      const found = this.entriesBySocket.get(sid);
      this.entriesBySocket.delete(sid);
      if (found) matchedEntries.push(found);
    }

    const botsNeeded = Math.max(0, bucket.targetPlayers - matchedEntries.length);

    if (bucket.humanSocketIds.length === 0) {
      this.buckets.delete(bucket.bucketKey);
    } else {
      bucket.botCount = 0;
      this.scheduleNextBot(bucket);
    }

    if (matchedEntries.length === 0) {
      return {
        ok: false,
        code: 'NO_PLAYERS_IN_QUEUE',
        error: 'No active players remained in the queue.',
      };
    }

    const created = this.roomManager.createPublicMatchRoom({
      mapId: bucket.mapId,
      gameSpeed: bucket.gameSpeed,
      seats: matchedEntries.map((m) => ({
        nickname: m.nickname,
        clientIp: m.clientIp,
        socketId: m.socketId,
        preferredColor: m.preferredColor,
        preferredTokenEmoji: m.preferredTokenEmoji,
        userId: m.userId,
      })),
      botCount: botsNeeded,
      botDifficulty: ONLINE_MATCH_BOT_DIFFICULTY,
    });

    if (!created.ok) {
      return created;
    }

    const hostAssignment = created.data.assignments[0]!;
    return {
      ok: true,
      matched: true,
      match: {
        roomCode: created.data.roomCode,
        hostPlayerId: hostAssignment.credentials.playerId,
        hostSessionToken: hostAssignment.credentials.sessionToken,
        assignments: created.data.assignments,
      },
    };
  }

  private clearBucketTimer(bucket: MatchmakingBucket): void {
    if (bucket.botTimer) {
      clearTimeout(bucket.botTimer);
      bucket.botTimer = null;
    }
  }

  private buildStatusForEntry(entry: QueueEntry, queueSize: number): MatchmakingStatusPayload {
    return {
      status: 'SEARCHING',
      queueSize,
      targetPlayers: entry.targetPlayers,
      waitedSeconds: Math.max(0, Math.floor((Date.now() - entry.joinedAt) / 1000)),
      mapId: entry.mapId,
      gameSpeed: entry.gameSpeed,
    };
  }
}
