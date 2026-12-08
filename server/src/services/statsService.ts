import type { GameState } from '@capitalloop/shared';
import type { ServerRoomRecord } from '../rooms/roomTypes';
import type { AppDatabase } from './db/database';
import type { Logger } from './logger';

/**
 * Records a concluded match into the persistent database.
 *
 * Called exclusively by the server on the IN_GAME → FINISHED transition in
 * RoomManager.setRoomGameState — client payloads can never reach this path,
 * so every win, loss, XP point and level is server-validated.
 *
 * Guests (seats without a linked account) are skipped entirely; their match
 * still gets a matches row only if at least one registered human played.
 */
export class StatsService {
  constructor(
    private readonly db: AppDatabase,
    private readonly logger: Logger,
  ) {}

  recordMatchConclusion(record: ServerRoomRecord, gameState: GameState): void {
    void this.doRecord(record, gameState).catch((err: unknown) => {
      this.logger.error('Failed to record match conclusion', {
        roomCode: record.roomCode,
        error: err instanceof Error ? err.message : String(err),
      });
    });
  }

  private async doRecord(record: ServerRoomRecord, gameState: GameState): Promise<void> {
    if (!record.gameState || gameState.winnerId === null) return;

    const finishedAt = Date.now();
    const startedAt = gameState.startedAt || finishedAt;

    // Rank each registered human seat by the authoritative end-of-game ranking.
    const rankingByPlayer = new Map(
      (gameState.rankings ?? []).map((entry) => [entry.playerId, entry] as const),
    );

    const participants: Array<{
      userId: string;
      placement: number;
      isWinner: boolean;
      netWorth: number;
      propertiesBought: number;
    }> = [];

    for (const seat of record.players) {
      if (seat.isBot || !seat.userId) continue;
      const player = gameState.players[seat.id];
      if (!player) continue;

      const ranking = rankingByPlayer.get(seat.id);
      const placement =
        ranking?.rank ??
        (player.id === gameState.winnerId ? 1 : record.players.length);
      const netWorth = ranking?.netWorth ?? player.cash;

      participants.push({
        userId: seat.userId,
        placement,
        isWinner: player.id === gameState.winnerId,
        netWorth,
        propertiesBought: player.stats?.propertiesBought ?? 0,
      });
    }

    if (participants.length === 0) return;

    // Dedup safety: never record the same user twice for one match.
    const seen = new Set<string>();
    const deduped = participants.filter((p) => {
      if (seen.has(p.userId)) return false;
      seen.add(p.userId);
      return true;
    });

    await this.db.recordMatchConclusion({
      roomCode: record.roomCode,
      mapId: gameState.settings.mapId,
      mode: record.visibility ?? 'PRIVATE',
      startedAt,
      finishedAt,
      participants: deduped,
    });
  }
}
