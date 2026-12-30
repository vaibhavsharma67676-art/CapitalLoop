import type { ClientToServerEvents, ServerToClientEvents } from '@capitalloop/shared';
import type { Server, Socket } from 'socket.io';
import type { GameController } from '../game/gameController';
import type { RoomManager } from '../rooms/roomManager';
import type { SlidingWindowRateLimiter } from '../security/rateLimiter';
import { chatSendSchema } from '../security/validators';

export function registerChatSocketHandlers(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  socket: Socket<ClientToServerEvents, ServerToClientEvents>,
  roomManager: RoomManager,
  chatRateLimiter: SlidingWindowRateLimiter,
  gameController?: GameController,
): void {
  socket.on('chat:send', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;

    if (!chatRateLimiter.consume(`chat:${socket.id}`).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'You are sending chat messages too quickly.' });
      return;
    }

    const parsed = chatSendSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({
        ok: false,
        code: 'VALIDATION_ERROR',
        error: parsed.error.issues[0]?.message ?? 'Invalid chat message.',
      });
      return;
    }

    const result = roomManager.addChatMessage(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
      parsed.data.text,
      parsed.data.channel ?? 'ALL',
    );

    if (!result.ok) {
      ack(result);
      return;
    }

    // Team-only private chat: deliver exclusively to teammate sockets (never to opponents)
    if (result.data.channel === 'TEAM' && result.data.teamId) {
      const targetSocketIds = new Set(
        roomManager.getTeamSocketIds(parsed.data.roomCode, result.data.teamId),
      );
      targetSocketIds.add(socket.id);
      for (const sid of targetSocketIds) {
        io.sockets.sockets.get(sid)?.emit('chat:message', result.data);
      }
    } else {
      io.to(parsed.data.roomCode).emit('chat:message', result.data);
    }

    gameController?.handleHumanChatMessage(parsed.data.roomCode, result.data);

    ack({ ok: true, data: { messageId: result.data.id } });
  });
}
