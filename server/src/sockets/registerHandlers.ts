import type { ClientToServerEvents, ServerToClientEvents, GameState } from '@capitalloop/shared';
import type { Server } from 'socket.io';
import type { ServerConfig } from '../config';
import type { GameController } from '../game/gameController';
import type { MatchmakingManager } from '../rooms/matchmakingManager';
import type { RoomManager } from '../rooms/roomManager';
import type { ServerRoomRecord } from '../rooms/roomTypes';
import { SlidingWindowRateLimiter } from '../security/rateLimiter';
import type { Logger } from '../services/logger';
import { registerChatSocketHandlers } from './chatSocketHandlers';
import { registerGameSocketHandlers } from './gameSocketHandlers';
import { registerMatchmakingSocketHandlers } from './matchmakingSocketHandlers';
import { registerRoomSocketHandlers } from './roomSocketHandlers';

export function registerSocketHandlers(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  roomManager: RoomManager,
  matchmakingManager: MatchmakingManager,
  gameController: GameController,
  config: ServerConfig,
  logger: Logger,
  deps: {
    /** Fast signature-only account binding for sockets (from the session cookie). */
    resolveSocketUserId?: (cookieHeader: string | undefined) => string | null;
    /** Server-authoritative stats/XP recording when a match concludes. */
    onMatchConcluded?: (roomCode: string, record: ServerRoomRecord, gameState: GameState) => void;
  } = {},
): () => void {
  const joinRateLimiter = new SlidingWindowRateLimiter(30, 60_000);
  const eventRateLimiter = new SlidingWindowRateLimiter(
    config.socketMaxEventsPerWindow,
    config.socketWindowMs,
  );
  const chatRateLimiter = new SlidingWindowRateLimiter(12, 10_000);

  const pruneInterval = setInterval(() => {
    joinRateLimiter.prune();
    eventRateLimiter.prune();
    chatRateLimiter.prune();
  }, 60_000);
  pruneInterval.unref();

  roomManager.setHooks({
    onRoomUpdated: (roomCode, snapshot) => {
      io.to(roomCode).emit('room:state', snapshot);
    },
    onPlayerKicked: (socketId, roomCode, reason) => {
      const targetSocket = io.sockets.sockets.get(socketId);
      if (targetSocket) {
        targetSocket.emit('room:kicked', { roomCode, reason });
        void targetSocket.leave(roomCode);
      }
    },
    onInGameKickApplied: (roomCode) => {
      const record = roomManager.getRoomRecord(roomCode);
      if (record?.gameState && (record.status === 'IN_GAME' || record.status === 'FINISHED')) {
        const serverNow = Date.now();
        io.to(roomCode).emit('game:state', {
          roomCode,
          gameState: roomManager.sanitizeGameStateForClient(record, record.gameState, serverNow),
          events:
            record.gameState.phase === 'GAME_OVER' && record.gameState.winnerId
              ? [{ type: 'GAME_FINISHED', winnerId: record.gameState.winnerId }]
              : [],
          serverNow,
        });
        gameController.syncTimersForRoom(roomCode);
      }
    },
    onMatchConcluded: deps.onMatchConcluded,
  });

  matchmakingManager.setHooks({
    onQueueUpdated: (updates) => {
      for (const { socketId, status } of updates) {
        io.sockets.sockets.get(socketId)?.emit('matchmaking:status', status);
      }
    },
    onMatchFormed: (match) => {
      const record = roomManager.getRoomRecord(match.roomCode);
      if (!record) return;

      for (const assignment of match.assignments) {
        const peerSocket = io.sockets.sockets.get(assignment.socketId);
        if (peerSocket) {
          void peerSocket.join(match.roomCode);
        }
      }

      const snapshot = roomManager.toSnapshot(record);
      for (const assignment of match.assignments) {
        const peerSocket = io.sockets.sockets.get(assignment.socketId);
        if (peerSocket) {
          peerSocket.emit('matchmaking:matched', {
            credentials: assignment.credentials,
            room: snapshot,
          });
        }
      }
    },
  });

  io.on('connection', (socket) => {
    logger.debug('Socket connected', { socketId: socket.id });

    // Bind the socket to the logged-in account (if any) for stats tracking.
    const cookieHeader = socket.handshake.headers.cookie;
    socket.data.userId = deps.resolveSocketUserId
      ? deps.resolveSocketUserId(typeof cookieHeader === 'string' ? cookieHeader : undefined)
      : null;

    registerRoomSocketHandlers(
      io,
      socket,
      roomManager,
      gameController,
      joinRateLimiter,
      eventRateLimiter,
      config.trustProxy,
      matchmakingManager,
    );
    registerMatchmakingSocketHandlers(
      io,
      socket,
      roomManager,
      matchmakingManager,
      gameController,
      joinRateLimiter,
      config.trustProxy,
    );
    registerGameSocketHandlers(socket, gameController, eventRateLimiter);
    registerChatSocketHandlers(io, socket, roomManager, chatRateLimiter, gameController);

    socket.on('disconnect', (reason) => {
      logger.debug('Socket disconnected', { socketId: socket.id, reason });

      const cancelled = matchmakingManager.cancel(socket.id);
      if (cancelled.updatedStatus) {
        for (const sid of cancelled.affectedSocketIds) {
          io.sockets.sockets.get(sid)?.emit(
            'matchmaking:status',
            matchmakingManager.getStatusForSocket(sid) ?? cancelled.updatedStatus,
          );
        }
      }

      const result = roomManager.handleSocketDisconnect(socket.id);
      if (result) {
        if (result.roomDeleted) {
          gameController.clearQuickMatchSetupTimeout(result.roomCode);
        } else if (result.snapshot) {
          io.to(result.roomCode).emit('room:state', result.snapshot);
        }
      }
    });
  });

  return () => {
    clearInterval(pruneInterval);
  };
}
