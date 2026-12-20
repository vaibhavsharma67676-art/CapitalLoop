import type { ClientToServerEvents, ReactionKind, ServerToClientEvents } from '@capitalloop/shared';
import type { Server, Socket } from 'socket.io';
import type { GameController } from '../game/gameController';
import type { MatchmakingManager } from '../rooms/matchmakingManager';
import type { RoomManager } from '../rooms/roomManager';
import type { SlidingWindowRateLimiter } from '../security/rateLimiter';
import {
  addBotSchema,
  assignTeamSchema,
  authEnvelopeSchema,
  castKickVoteSchema,
  createRoomSchema,
  joinRoomSchema,
  kickPlayerSchema,
  removeBotSchema,
  setReadySchema,
  startKickVoteSchema,
  toggleLockSchema,
  updateBotDifficultySchema,
  updateProfileSchema,
  updateSettingsSchema,
} from '../security/validators';

const REACTION_COOLDOWN_MS = 3000;
const reactionCooldowns = new Map<string, number>();

const ALLOWED_REACTION_PRESETS: Record<string, ReactionKind> = {
  e_laugh: 'EMOJI',
  e_money: 'EMOJI',
  e_cry: 'EMOJI',
  e_fire: 'EMOJI',
  e_devil: 'EMOJI',
  e_clap: 'EMOJI',
  e_shock: 'EMOJI',
  e_deal: 'EMOJI',
  q_payup: 'QUICK_TEXT',
  q_nicedeal: 'QUICK_TEXT',
  q_unlucky: 'QUICK_TEXT',
  q_nomercy: 'QUICK_TEXT',
  q_hurry: 'QUICK_TEXT',
  q_lucky: 'QUICK_TEXT',
  q_wait: 'QUICK_TEXT',
  q_gg: 'QUICK_TEXT',
};

export function getSocketClientIp(socket: Socket, trustProxy = 0): string {
  if (trustProxy > 0) {
    const forwarded = socket.handshake.headers['x-forwarded-for'];
    const raw = Array.isArray(forwarded) ? forwarded.join(',') : forwarded;
    if (typeof raw === 'string' && raw.length > 0) {
      const hops = raw
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean);
      if (hops.length > 0) {
        const index = Math.max(0, hops.length - trustProxy);
        return hops[index] || socket.handshake.address || 'unknown';
      }
    }
  }
  return socket.handshake.address || 'unknown';
}

export function registerRoomSocketHandlers(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  socket: Socket<ClientToServerEvents, ServerToClientEvents>,
  roomManager: RoomManager,
  gameController: GameController,
  joinRateLimiter: SlidingWindowRateLimiter,
  eventRateLimiter: SlidingWindowRateLimiter,
  trustProxy = 0,
  matchmakingManager?: MatchmakingManager,
): void {
  const clientIp = getSocketClientIp(socket, trustProxy);

  const cancelAnyPendingMatchmaking = () => {
    if (!matchmakingManager) return;
    const cancelled = matchmakingManager.cancel(socket.id);
    if (cancelled.updatedStatus) {
      for (const sid of cancelled.affectedSocketIds) {
        io.sockets.sockets.get(sid)?.emit('matchmaking:status', cancelled.updatedStatus);
      }
    }
  };

  socket.on('room:create', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!joinRateLimiter.consume(`create:${clientIp}`).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Too many room creation attempts. Wait a moment.' });
      return;
    }

    const parsed = createRoomSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: parsed.error.issues[0]?.message ?? 'Invalid input.' });
      return;
    }

    cancelAnyPendingMatchmaking();

    const result = roomManager.createPrivateRoom({
      nickname: parsed.data.nickname,
      clientIp,
      socketId: socket.id,
      preferredColor: parsed.data.preferredColor,
      preferredTokenEmoji: parsed.data.preferredTokenEmoji,
      userId: socket.data.userId ?? null,
      bots: parsed.data.bots,
    });

    if (!result.ok) {
      ack(result);
      return;
    }

    void socket.join(result.data.credentials.roomCode);

    ack({
      ok: true,
      data: {
        credentials: result.data.credentials,
        room: result.data.snapshot,
      },
    });
  });

  socket.on('room:join', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!joinRateLimiter.consume(`join:${clientIp}`).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Too many join attempts. Please wait a moment.' });
      return;
    }

    const parsed = joinRoomSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: parsed.error.issues[0]?.message ?? 'Invalid room code or nickname.' });
      return;
    }

    cancelAnyPendingMatchmaking();

    const result = roomManager.joinPrivateRoom({
      roomCode: parsed.data.roomCode,
      nickname: parsed.data.nickname,
      clientIp,
      socketId: socket.id,
      preferredColor: parsed.data.preferredColor,
      preferredTokenEmoji: parsed.data.preferredTokenEmoji,
      userId: socket.data.userId ?? null,
    });

    if (!result.ok) {
      ack(result);
      return;
    }

    const code = result.data.credentials.roomCode;
    void socket.join(code);
    io.to(code).emit('room:state', result.data.snapshot);
    ack({
      ok: true,
      data: {
        credentials: result.data.credentials,
        room: result.data.snapshot,
      },
    });
  });

  socket.on('room:reconnect', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!joinRateLimiter.consume(`reconnect:${clientIp}`).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Too many reconnect attempts.' });
      return;
    }

    const parsed = authEnvelopeSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: 'Invalid session credentials.' });
      return;
    }

    cancelAnyPendingMatchmaking();

    const result = roomManager.reconnectSeat({
      roomCode: parsed.data.roomCode,
      playerId: parsed.data.playerId,
      sessionToken: parsed.data.sessionToken,
      socketId: socket.id,
    });

    if (!result.ok) {
      ack(result);
      return;
    }

    if (result.data.previousSocketId && result.data.previousSocketId !== socket.id) {
      const oldSocket = io.sockets.sockets.get(result.data.previousSocketId);
      if (oldSocket) {
        void oldSocket.leave(parsed.data.roomCode);
      }
    }

    void socket.join(parsed.data.roomCode);
    // Broadcast public-only snapshot to the room, return team-aware viewerSnapshot only to the reconnecting player
    io.to(parsed.data.roomCode).emit('room:state', result.data.snapshot);
    gameController.syncTimersForRoom(parsed.data.roomCode);
    ack({ ok: true, data: { room: result.data.viewerSnapshot } });
  });

  socket.on('room:leave', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    const parsed = authEnvelopeSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: 'Invalid leave payload.' });
      return;
    }

    const result = roomManager.leaveRoom(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
    );
    if (!result.ok) {
      ack(result);
      return;
    }

    void socket.leave(parsed.data.roomCode);
    if (result.data.roomDeleted) {
      gameController.clearQuickMatchSetupTimeout(parsed.data.roomCode);
      io.to(parsed.data.roomCode).emit('room:kicked', {
        roomCode: parsed.data.roomCode,
        reason: 'Match setup cancelled because a player left.',
      });
    } else if (result.data.snapshot) {
      io.to(parsed.data.roomCode).emit('room:state', result.data.snapshot);
    }
    ack({ ok: true, data: { left: true } });
  });

  socket.on('room:setReady', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!eventRateLimiter.consume(socket.id).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Please wait a moment.' });
      return;
    }

    const parsed = setReadySchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: 'Invalid ready payload.' });
      return;
    }

    const result = roomManager.setPlayerReady(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
      parsed.data.isReady,
    );
    if (!result.ok) {
      ack(result);
      return;
    }

    io.to(parsed.data.roomCode).emit('room:state', result.data);
    ack({ ok: true, data: { isReady: parsed.data.isReady } });
  });

  socket.on('room:updateProfile', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!eventRateLimiter.consume(socket.id).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Please wait a moment.' });
      return;
    }

    const parsed = updateProfileSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: parsed.error.issues[0]?.message ?? 'Invalid profile update.' });
      return;
    }

    const result = roomManager.updatePlayerProfile(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
      { color: parsed.data.color, tokenEmoji: parsed.data.tokenEmoji },
    );
    if (!result.ok) {
      ack(result);
      return;
    }

    io.to(parsed.data.roomCode).emit('room:state', result.data);
    ack({ ok: true, data: { updated: true } });
  });

  socket.on('room:updateSettings', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!eventRateLimiter.consume(socket.id).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Please wait a moment before changing more settings.' });
      return;
    }

    const parsed = updateSettingsSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: parsed.error.issues[0]?.message ?? 'Invalid settings.' });
      return;
    }

    const result = roomManager.updateRoomSettings(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
      parsed.data.settings,
    );
    if (!result.ok) {
      ack(result);
      return;
    }

    io.to(parsed.data.roomCode).emit('room:state', result.data);
    ack({ ok: true, data: { updated: true } });
  });

  socket.on('room:toggleLock', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!eventRateLimiter.consume(socket.id).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Please wait a moment.' });
      return;
    }

    const parsed = toggleLockSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: 'Invalid lock request.' });
      return;
    }

    const result = roomManager.toggleRoomLock(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
      parsed.data.isLocked,
    );
    if (!result.ok) {
      ack(result);
      return;
    }

    io.to(parsed.data.roomCode).emit('room:state', result.data);
    ack({ ok: true, data: { isLocked: parsed.data.isLocked } });
  });

  /** Direct host kick — Private Lobby only. */
  socket.on('room:kickPlayer', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!eventRateLimiter.consume(socket.id).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Please wait a moment.' });
      return;
    }

    const parsed = kickPlayerSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: 'Invalid kick request.' });
      return;
    }

    const result = roomManager.kickPlayer(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
      parsed.data.targetPlayerId,
    );
    if (!result.ok) {
      ack(result);
      return;
    }

    if (result.data.kickedSocketId) {
      const targetSocket = io.sockets.sockets.get(result.data.kickedSocketId);
      if (targetSocket) {
        targetSocket.emit('room:kicked', {
          roomCode: parsed.data.roomCode,
          reason: 'You were removed from the private room by the host.',
        });
        void targetSocket.leave(parsed.data.roomCode);
      }
    }

    io.to(parsed.data.roomCode).emit('room:state', result.data.snapshot);
    ack({ ok: true, data: { kicked: true } });
  });

  /** Democratic Vote-to-Kick initiation — In-Game (Private & Play Online). */
  socket.on('room:startKickVote', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!eventRateLimiter.consume(socket.id).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Please wait a moment.' });
      return;
    }

    const parsed = startKickVoteSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: 'Invalid vote kick request.' });
      return;
    }

    const result = roomManager.startKickVote(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
      parsed.data.targetPlayerId,
    );
    if (!result.ok) {
      ack(result);
      return;
    }

    io.to(parsed.data.roomCode).emit('room:state', result.data.snapshot);
    ack({ ok: true, data: { voteId: result.data.voteId } });
  });

  /** Cast YES/NO vote on an active Kick Vote ballot. */
  socket.on('room:castKickVote', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!eventRateLimiter.consume(socket.id).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Please wait a moment.' });
      return;
    }

    const parsed = castKickVoteSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: 'Invalid vote submission.' });
      return;
    }

    const result = roomManager.castKickVote(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
      parsed.data.voteId,
      parsed.data.vote,
    );
    if (!result.ok) {
      ack(result);
      return;
    }

    if (result.data.kickedSocketId) {
      const targetSocket = io.sockets.sockets.get(result.data.kickedSocketId);
      if (targetSocket) {
        targetSocket.emit('room:kicked', {
          roomCode: parsed.data.roomCode,
          reason: 'You were removed from the match by player vote.',
        });
        void targetSocket.leave(parsed.data.roomCode);
      }
    }

    io.to(parsed.data.roomCode).emit('room:state', result.data.snapshot);

    if (result.data.passed) {
      const record = roomManager.getRoomRecord(parsed.data.roomCode);
      if (record?.gameState && (record.status === 'IN_GAME' || record.status === 'FINISHED')) {
        const serverNow = Date.now();
        io.to(parsed.data.roomCode).emit('game:state', {
          roomCode: parsed.data.roomCode,
          gameState: roomManager.sanitizeGameStateForClient(record, record.gameState, serverNow),
          events:
            record.gameState.phase === 'GAME_OVER' && record.gameState.winnerId
              ? [{ type: 'GAME_FINISHED', winnerId: record.gameState.winnerId }]
              : [],
          serverNow,
        });
        gameController.syncTimersForRoom(parsed.data.roomCode);
      }
    }

    ack({ ok: true, data: { recorded: true } });
  });

  // Section 17: host assigns a player to a team (TEAM mode only).
  socket.on('room:assignTeam', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!eventRateLimiter.consume(socket.id).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Please wait a moment.' });
      return;
    }

    const parsed = assignTeamSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: parsed.error.issues[0]?.message ?? 'Invalid team assignment.' });
      return;
    }

    const result = roomManager.assignPlayerTeam(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
      parsed.data.targetPlayerId,
      parsed.data.teamId,
    );
    if (!result.ok) {
      ack(result);
      return;
    }

    io.to(parsed.data.roomCode).emit('room:state', result.data);
    ack({ ok: true, data: { updated: true } });
  });

  socket.on('room:addBot', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!eventRateLimiter.consume(socket.id).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Please wait a moment.' });
      return;
    }

    const parsed = addBotSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({
        ok: false,
        code: 'VALIDATION_ERROR',
        error: parsed.error.issues[0]?.message ?? 'Invalid bot configuration.',
      });
      return;
    }

    const result = roomManager.addBotToRoom(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
      parsed.data.difficulty,
      parsed.data.nickname,
    );
    if (!result.ok) {
      ack(result);
      return;
    }

    io.to(parsed.data.roomCode).emit('room:state', result.data.snapshot);
    ack({ ok: true, data: { botId: result.data.botId } });
  });

  socket.on('room:removeBot', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!eventRateLimiter.consume(socket.id).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Please wait a moment.' });
      return;
    }

    const parsed = removeBotSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: 'Invalid remove bot request.' });
      return;
    }

    const result = roomManager.removeBotFromRoom(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
      parsed.data.botId,
    );
    if (!result.ok) {
      ack(result);
      return;
    }

    io.to(parsed.data.roomCode).emit('room:state', result.data);
    ack({ ok: true, data: { removed: true } });
  });

  socket.on('room:updateBotDifficulty', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!eventRateLimiter.consume(socket.id).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Please wait a moment.' });
      return;
    }

    const parsed = updateBotDifficultySchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: 'Invalid bot difficulty request.' });
      return;
    }

    const result = roomManager.updateBotDifficulty(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
      parsed.data.botId,
      parsed.data.difficulty,
    );
    if (!result.ok) {
      ack(result);
      return;
    }

    io.to(parsed.data.roomCode).emit('room:state', result.data);
    ack({ ok: true, data: { updated: true } });
  });

  socket.on('room:startGame', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!eventRateLimiter.consume(socket.id).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Please wait a moment.' });
      return;
    }

    const parsed = authEnvelopeSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: 'Invalid start request.' });
      return;
    }

    const result = gameController.startGame(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
    );
    ack(result);
  });

  socket.on('room:returnToLobby', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    const parsed = authEnvelopeSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: 'Invalid rematch request.' });
      return;
    }

    const result = gameController.handleReturnToLobby(
      parsed.data.roomCode,
      parsed.data.playerId,
      parsed.data.sessionToken,
    );
    ack(result);
  });

    /** Ephemeral Emoji Reactions & Quick Messages — zero core game-state mutation. */
  socket.on('room:sendReaction', (rawPayload, ack) => {
    if (typeof ack !== 'function') return;
    if (!eventRateLimiter.consume(socket.id).allowed) {
      ack({ ok: false, code: 'RATE_LIMITED', error: 'Wait a moment before reacting again.' });
      return;
    }

    const parsedAuth = authEnvelopeSchema.safeParse(rawPayload);
    const rawPresetId =
      rawPayload && typeof rawPayload === 'object' && 'presetId' in rawPayload
        ? (rawPayload as { presetId?: unknown }).presetId
        : undefined;

    if (!parsedAuth.success || typeof rawPresetId !== 'string') {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: 'Invalid reaction.' });
      return;
    }

    const kind = ALLOWED_REACTION_PRESETS[rawPresetId];
    if (!kind) {
      ack({ ok: false, code: 'VALIDATION_ERROR', error: 'Unknown reaction preset.' });
      return;
    }

    const { roomCode, playerId } = parsedAuth.data;
    if (!socket.rooms.has(roomCode)) {
      ack({ ok: false, code: 'FORBIDDEN', error: 'You are not in this room.' });
      return;
    }

    const record = roomManager.getRoomRecord(roomCode);
    if (!record) {
      ack({ ok: false, code: 'NOT_FOUND', error: 'Room not found.' });
      return;
    }

    if (record.gameState) {
      const player = record.gameState.players[playerId];
      if (!player || player.isBot) {
        ack({ ok: false, code: 'FORBIDDEN', error: 'Invalid player for reaction.' });
        return;
      }
    }

    const now = Date.now();
    const cooldownKey = `${roomCode}:${playerId}`;
    const lastSent = reactionCooldowns.get(cooldownKey) ?? 0;
    if (now - lastSent < REACTION_COOLDOWN_MS) {
      ack({ ok: false, code: 'COOLDOWN', error: 'Wait 3 seconds between reactions.' });
      return;
    }

    reactionCooldowns.set(cooldownKey, now);
    if (reactionCooldowns.size > 500) {
      for (const [k, ts] of reactionCooldowns) {
        if (now - ts > REACTION_COOLDOWN_MS * 4) reactionCooldowns.delete(k);
      }
    }

    io.to(roomCode).emit('room:reaction', {
      id: `rx_${now}_${Math.random().toString(36).slice(2, 6)}`,
      roomCode,
      playerId,
      kind,
      presetId: rawPresetId,
      timestamp: now,
    });

    ack({ ok: true, data: { sent: true } });
  });
}
