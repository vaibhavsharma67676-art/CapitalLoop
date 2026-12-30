import type {
  ChatChannel,
  ChatTypingPayload,
  ClientToServerEvents,
  ServerToClientEvents,
} from '@capitalloop/shared';
import type { Server, Socket } from 'socket.io';
import type { GameController } from '../game/gameController';
import type { RoomManager } from '../rooms/roomManager';
import type { SlidingWindowRateLimiter } from '../security/rateLimiter';
import { chatSendSchema } from '../security/validators';

const TYPING_THROTTLE_MS = 600;
const lastTypingBySocket = new Map<string, number>();

export function registerChatSocketHandlers(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  socket: Socket<ClientToServerEvents, ServerToClientEvents>,
  roomManager: RoomManager,
  chatRateLimiter: SlidingWindowRateLimiter,
  gameController?: GameController,
): void {
  socket.on('chat:typing', (rawPayload) => {
    if (!rawPayload || typeof rawPayload !== 'object') return;
    const payload = rawPayload as {
      roomCode?: unknown;
      playerId?: unknown;
      sessionToken?: unknown;
      isTyping?: unknown;
      channel?: unknown;
    };

    if (
      typeof payload.roomCode !== 'string' ||
      typeof payload.playerId !== 'string' ||
      typeof payload.sessionToken !== 'string' ||
      typeof payload.isTyping !== 'boolean'
    ) {
      return;
    }

    // Light throttle for repeated "true" pings; always let "false" through immediately
    const now = Date.now();
    if (payload.isTyping) {
      const lastAt = lastTypingBySocket.get(socket.id) ?? 0;
      if (now - lastAt < TYPING_THROTTLE_MS) return;
      lastTypingBySocket.set(socket.id, now);
      if (lastTypingBySocket.size > 500) {
        for (const [sid, ts] of lastTypingBySocket) {
          if (now - ts > 30_000) lastTypingBySocket.delete(sid);
        }
      }
    }

    const auth = roomManager.authenticateSeat(
      payload.roomCode,
      payload.playerId,
      payload.sessionToken,
    );
    if (!auth.ok) return;

    const { record, seat } = auth.data;
    const requestedChannel: ChatChannel = payload.channel === 'TEAM' ? 'TEAM' : 'ALL';
    let resolvedChannel: ChatChannel = 'ALL';
    let resolvedTeamId: string | null = null;

    if (requestedChannel === 'TEAM' && record.settings.gameMode === 'TEAM') {
      const effectiveTeamId =
        record.gameState?.players[seat.id]?.teamId ?? seat.teamId ?? null;
      if (!effectiveTeamId) return;
      resolvedChannel = 'TEAM';
      resolvedTeamId = effectiveTeamId;
    }

    const out: ChatTypingPayload = {
      roomCode: record.roomCode,
      playerId: seat.id,
      playerName: seat.nickname,
      playerColor: seat.color,
      isTyping: payload.isTyping,
      channel: resolvedChannel,
      teamId: resolvedTeamId,
    };

    if (resolvedChannel === 'TEAM' && resolvedTeamId) {
      const teamSockets = roomManager.getTeamSocketIds(record.roomCode, resolvedTeamId);
      for (const sid of teamSockets) {
        if (sid === socket.id) continue;
        io.sockets.sockets.get(sid)?.emit('chat:typing', out);
      }
    } else {
      socket.to(record.roomCode).emit('chat:typing', out);
    }
  });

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

    const clearTypingPayload: ChatTypingPayload = {
      roomCode: result.data.roomCode,
      playerId: result.data.senderId,
      playerName: result.data.senderName,
      playerColor: result.data.senderColor,
      isTyping: false,
      channel: result.data.channel ?? 'ALL',
      teamId: result.data.teamId ?? null,
    };

    // Team-only private chat: deliver exclusively to teammate sockets (never to opponents)
    if (result.data.channel === 'TEAM' && result.data.teamId) {
      const targetSocketIds = new Set(
        roomManager.getTeamSocketIds(parsed.data.roomCode, result.data.teamId),
      );
      targetSocketIds.add(socket.id);
      for (const sid of targetSocketIds) {
        const target = io.sockets.sockets.get(sid);
        if (!target) continue;
        if (sid !== socket.id) {
          target.emit('chat:typing', clearTypingPayload);
        }
        target.emit('chat:message', result.data);
      }
    } else {
      socket.to(parsed.data.roomCode).emit('chat:typing', clearTypingPayload);
      io.to(parsed.data.roomCode).emit('chat:message', result.data);
    }

    gameController?.handleHumanChatMessage(parsed.data.roomCode, result.data);

    ack({ ok: true, data: { messageId: result.data.id } });
  });

  socket.on('disconnect', () => {
    lastTypingBySocket.delete(socket.id);
  });
}
