import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCapitalLoopServer, type CapitalLoopServerInstance } from '../../server/src/app';
import { loadServerConfig } from '../../server/src/config';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { io, type Socket } from 'socket.io-client';

let server: CapitalLoopServerInstance;
let httpUrl: string;

function client(): Socket {
  return io(httpUrl, { transports: ['websocket'] });
}

type Ack<T> = { ok: boolean; data?: T; error?: string; code?: string };

function emitAck<T>(
  socket: Socket,
  event: string,
  payload: Record<string, unknown>,
): Promise<Ack<T>> {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res: Ack<T>) => resolve(res));
  });
}

beforeAll(async () => {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'capitalloop-emoji-'));
  const config = loadServerConfig({
    nodeEnv: 'test',
    port: 0,
    dataDir,
    enablePersistence: true,
    matchmakingEnabled: false,
    jwtSecret: 'test-secret-emoji',
    databaseUrl: '',
    sqliteDbFile: path.join(dataDir, 'test.db'),
  });
  server = await createCapitalLoopServer(config);
  await server.init();
  await new Promise<void>((resolve) => {
    server.httpServer.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.httpServer.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  httpUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await server.close();
});

describe('Universal emoji player tokens (server flow)', () => {
  it('creates a room with a preferred emoji token and syncs it to all players', async () => {
    const host = client();
    await new Promise<void>((r) => (host.connected ? r() : host.once('connect', () => r())));

    const created = await emitAck<{
      credentials: { playerId: string; sessionToken: string; roomCode: string };
      room: { players: Array<{ tokenEmoji: string; nickname: string }> };
    }>(host, 'room:create', { nickname: 'EmojiHost', preferredTokenEmoji: '🐉' });

    expect(created.ok).toBe(true);
    expect(created.data!.room.players[0]!.tokenEmoji).toBe('🐉');

    const { credentials, room } = created.data!;

    // Second player joins with another emoji and receives the snapshot.
    const guest = client();
    await new Promise<void>((r) => (guest.connected ? r() : guest.once('connect', () => r())));
    const joined = await emitAck<{
      credentials: { playerId: string; sessionToken: string };
      room: { players: Array<{ tokenEmoji: string; nickname: string }> };
    }>(guest, 'room:join', { roomCode: credentials.roomCode, nickname: 'EmojiGuest', preferredTokenEmoji: '🦊' });

    expect(joined.ok).toBe(true);
    const emojis = joined.data!.room.players.map((p) => p.tokenEmoji);
    expect(emojis).toContain('🐉');
    expect(emojis).toContain('🦊');

    // updateProfile switches to a new emoji — and blocks duplicates.
    const switched = await emitAck<unknown>(guest, 'room:updateProfile', {
      roomCode: credentials.roomCode,
      playerId: joinedRoomPlayerId(joined),
      sessionToken: joinedSessionToken(joined),
      tokenEmoji: '🚀',
    });
    expect(switched.ok).toBe(true);

    const duplicate = await emitAck<unknown>(guest, 'room:updateProfile', {
      roomCode: credentials.roomCode,
      playerId: joinedRoomPlayerId(joined),
      sessionToken: joinedSessionToken(joined),
      tokenEmoji: '🐉', // already used by host
    });
    expect(duplicate.ok).toBe(false);
    expect(duplicate.code).toBe('TOKEN_TAKEN');

    // Invalid emoji payloads are rejected by validation.
    const invalid = await emitAck<unknown>(guest, 'room:updateProfile', {
      roomCode: credentials.roomCode,
      playerId: joinedRoomPlayerId(joined),
      sessionToken: joinedSessionToken(joined),
      tokenEmoji: '<script>',
    });
    expect(invalid.ok).toBe(false);

    // Leave rooms while still connected (host leaves last → room deleted).
    await emitAck(guest, 'room:leave', {
      roomCode: credentials.roomCode,
      playerId: joinedRoomPlayerId(joined),
      sessionToken: joinedSessionToken(joined),
    });
    await emitAck(host, 'room:leave', {
      roomCode: credentials.roomCode,
      playerId: credentials.playerId,
      sessionToken: credentials.sessionToken,
    });
    expect(room.players.length).toBeGreaterThanOrEqual(1);
    host.disconnect();
    guest.disconnect();
  });

  it('rejects non-emoji preferredTokenEmoji at room creation', async () => {
    const s = client();
    await new Promise<void>((r) => (s.connected ? r() : s.once('connect', () => r())));
    const bad = await emitAck(s, 'room:create', {
      nickname: 'BadEmoji',
      preferredTokenEmoji: 'not-an-emoji',
    });
    expect(bad.ok).toBe(false);
    expect(bad.code).toBe('VALIDATION_ERROR');
    s.disconnect();
  });
});

// Helpers to extract join ack fields without repeating casts in the test body.
function joinedRoomPlayerId(
  joined: Ack<{ credentials: { playerId: string; sessionToken: string } }>,
): string {
  return joined.data?.credentials.playerId ?? '';
}

function joinedSessionToken(
  joined: Ack<{ credentials: { playerId: string; sessionToken: string } }>,
): string {
  return joined.data?.credentials.sessionToken ?? '';
}
