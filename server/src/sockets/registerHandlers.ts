import type { ClientToServerEvents, ServerToClientEvents } from '@capitalloop/shared';
import type { Server } from 'socket.io';
import type { ServerConfig } from '../config';
import type { GameController } from '../game/gameController';
import type { MatchmakingManager } from '../rooms/matchmakingManager';
import type { RoomManager } from '../rooms/roomManager';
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
  });

  io.on('connection', (socket) => {
    logger.debug('Socket connected', { socketId: socket.id });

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
    registerChatSocketHandlers(io, socket, roomManager, chatRateLimiter);

    socket.on('disconnect', (reason) => {
      logger.debug('Socket disconnected', { socketId: socket.id, reason });

      const cancelled = matchmakingManager.cancel(socket.id);
      if (cancelled.updatedStatus) {
        for (const sid of cancelled.affectedSocketIds) {
          io.sockets.sockets.get(sid)?.emit('matchmaking:status', cancelled.updatedStatus);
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
