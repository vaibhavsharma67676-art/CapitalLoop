import type { GameState } from '@capitalloop/shared';
import type { ServerRoomRecord } from '../rooms/roomTypes';
import type { AppDatabase, OnlineBotMatchResultInput } from './db/database';
import type { Logger } from './logger';

/**
 * Records a concluded match into the persistent database.
 *
 * Called exclusively by the server on the IN_GAME → FINISHED transition in
 * RoomManager.setRoomGameState — client payloads can never reach this path,
 * so every win, loss, XP point and level is server-validated.
 *
 * - Registered human accounts update `users`, `matches`, and `match_participants`.
 * - Play Online (`PUBLIC_MATCH`) human-like bots update `online_bot_stats` so their
 *   live leaderboard wins, losses, XP and level progress after every match.
 * - Private room bots (`Atlas AI`, `Nova AI`, etc.) are never recorded.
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
    const isTeamVictory =
      gameState.settings.gameMode === 'TEAM' && Boolean(gameState.winnerTeamId);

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

    const onlineBotResults: OnlineBotMatchResultInput[] = [];
    const isPublicMatch = record.visibility === 'PUBLIC_MATCH';

    for (const seat of record.players) {
      const player = gameState.players[seat.id];
      if (!player) continue;

      const ranking = rankingByPlayer.get(seat.id);
      const isWinner = isTeamVictory
        ? Boolean(player.teamId && player.teamId === gameState.winnerTeamId)
        : player.id === gameState.winnerId;
      const netWorth = ranking?.netWorth ?? player.cash;
      const propertiesBought = player.stats?.propertiesBought ?? 0;

      if (seat.isBot) {
        if (isPublicMatch) {
          onlineBotResults.push({
            nickname: seat.nickname,
            isWinner,
            netWorth,
            propertiesBought,
          });
        }
        continue;
      }

      if (!seat.userId) continue;

      const placement =
        ranking?.rank ??
        (isWinner ? 1 : record.players.length);

      participants.push({
        userId: seat.userId,
        placement,
        isWinner,
        netWorth,
        propertiesBought,
      });
    }

    if (participants.length > 0) {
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

    if (onlineBotResults.length > 0) {
      await this.db.recordOnlineBotResults(record.roomCode, onlineBotResults);
    }
  }
}
