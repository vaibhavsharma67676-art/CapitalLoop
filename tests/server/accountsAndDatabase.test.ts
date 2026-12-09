import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCapitalLoopServer, type CapitalLoopServerInstance } from '../../server/src/app';
import { loadServerConfig } from '../../server/src/config';
import { sanitizeTokenEmoji } from '@capitalloop/shared';
import { AppDatabase } from '../../server/src/services/db/database';
import { createSqlAdapter } from '../../server/src/services/db/sqlAdapter';
import { createLogger } from '../../server/src/services/logger';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

let server: CapitalLoopServerInstance;
let httpUrl: string;

const testLogger = createLogger('error', true);

async function startServer(): Promise<CapitalLoopServerInstance> {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'capitalloop-auth-'));
  const config = loadServerConfig({
    nodeEnv: 'test',
    port: 0,
    dataDir,
    enablePersistence: true,
    matchmakingEnabled: true,
    jwtSecret: 'test-secret-capitalloop',
    databaseUrl: '',
    sqliteDbFile: path.join(dataDir, 'test.db'),
  });
  const instance = await createCapitalLoopServer(config);
  await instance.init();
  await new Promise<void>((resolve) => {
    instance.httpServer.listen(0, '127.0.0.1', () => resolve());
  });
  const address = instance.httpServer.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  httpUrl = `http://127.0.0.1:${port}`;
  return instance;
}

function api(pathname: string, init?: RequestInit): Promise<Response> {
  return fetch(`${httpUrl}${pathname}`, init);
}

beforeAll(async () => {
  server = await startServer();
});

afterAll(async () => {
  await server.close();
});

describe('Universal emoji token validation (shared)', () => {
  it('accepts single emoji and compound sequences, rejects text & markup', () => {
    expect(sanitizeTokenEmoji('😎')).toBe('😎');
    expect(sanitizeTokenEmoji('🚀')).toBe('🚀');
    expect(sanitizeTokenEmoji('👨‍👩‍👧‍👦')).toBe('👨‍👩‍👧‍👦'); // ZWJ family
    expect(sanitizeTokenEmoji(' thumbs up ')).toBe(null); // plain ASCII word
    expect(sanitizeTokenEmoji('<img>')).toBe(null);
    expect(sanitizeTokenEmoji('😎😎😎😎😎😎😎😎😎😎😎😎😎')).toBe(null); // too many units
    expect(sanitizeTokenEmoji('')).toBe(null);
    expect(sanitizeTokenEmoji('a\u0000b')).toBe(null);
  });
});

describe('Player accounts, database & leaderboard API', () => {
  it('signs up a new account and returns the profile with httpOnly cookie session', async () => {
    const res = await api('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'NeonRacer',
        email: 'neon@example.com',
        password: 'supersecret1',
      }),
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      ok: boolean;
      data: { user: { username: string; level: number; avatarUrl: string | null } };
    };
    expect(body.ok).toBe(true);
    expect(body.data.user.username).toBe('NeonRacer');
    expect(body.data.user.level).toBe(1);

    const setCookie = res.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('cl_session=');
    expect(setCookie).toContain('HttpOnly');
  });

  it('rejects duplicate username and weak passwords with precise errors', async () => {
    const dup = await api('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'neonracer',
        email: 'other@example.com',
        password: 'supersecret1',
      }),
    });
    expect(dup.status).toBe(400);
    const dupBody = (await dup.json()) as { code: string };
    expect(dupBody.code).toBe('USERNAME_TAKEN');

    const weak = await api('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'validname', email: 'v@example.com', password: 'short' }),
    });
    expect(weak.status).toBe(400);
    const weakBody = (await weak.json()) as { code: string };
    expect(weakBody.code).toBe('WEAK_PASSWORD');
  });

  it('logs in by username AND email, and /api/auth/me resolves the session', async () => {
    for (const identifier of ['NeonRacer', 'neon@example.com']) {
      const login = await api('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password: 'supersecret1' }),
      });
      expect(login.status).toBe(200);
      const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

      const me = await api('/api/auth/me', { headers: { Cookie: cookie } });
      expect(me.status).toBe(200);
      const meBody = (await me.json()) as { data: { user: { username: string } } };
      expect(meBody.data.user.username).toBe('NeonRacer');
    }
  });

  it('rejects wrong credentials without leaking the user existence', async () => {
    const login = await api('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'NeonRacer', password: 'wrong-password' }),
    });
    expect(login.status).toBe(401);
    const body = (await login.json()) as { code: string };
    expect(body.code).toBe('INVALID_CREDENTIALS');
  });

  it('serves the leaderboard with server-side sorting', async () => {
    const board = await api('/api/leaderboard?sort=wins');
    expect(board.status).toBe(200);
    const body = (await board.json()) as {
      ok: boolean;
      data: { rows: Array<{ username: string }>; totalPlayers: number };
    };
    expect(body.ok).toBe(true);
    expect(body.data.totalPlayers).toBeGreaterThanOrEqual(1);
    expect(body.data.rows.some((r) => r.username === 'NeonRacer')).toBe(true);
  });

  it('logs out and invalidates the session server-side', async () => {
    const login = await api('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'NeonRacer', password: 'supersecret1' }),
    });
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

    const out = await api('/api/auth/logout', { method: 'POST', headers: { Cookie: cookie } });
    expect(out.status).toBe(200);

    // Session must now be invalid (revocation enforced against the DB row).
    const me = await api('/api/auth/me', { headers: { Cookie: cookie } });
    expect(me.status).toBe(401);
  });

  it('validates uploaded avatars: rejects non-image payloads, accepts real WebP bytes', async () => {
    const login = await api('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'NeonRacer', password: 'supersecret1' }),
    });
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

    // 1. Garbage "image" (valid base64, but not a real image format).
    const bad = await api('/api/profile/avatar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ image: 'data:image/png;base64,aGVsbG8gd29ybGQ=' }),
    });
    expect(bad.status).toBe(400);

    // 2. Minimal valid WebP (RIFF....WEBP header) — accepted and served back.
    const webpBytes = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1');
    const good = await api('/api/profile/avatar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ image: `data:image/webp;base64,${webpBytes.toString('base64')}` }),
    });
    expect(good.status).toBe(200);
    const goodBody = (await good.json()) as { data: { avatarUrl: string } };

    const avatar = await api(goodBody.data.avatarUrl);
    expect(avatar.status).toBe(200);
    expect(avatar.headers.get('content-type')).toBe('image/webp');
    expect(avatar.headers.get('cache-control')).toContain('immutable');
  });

  it('requires authentication for profile & avatar endpoints', async () => {
    const profile = await api('/api/profile');
    expect(profile.status).toBe(401);

    const upload = await api('/api/profile/avatar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: 'data:image/webp;base64,AAAA' }),
    });
    expect(upload.status).toBe(401);
  });
});

describe('Stats recording on match conclusion (server-authoritative)', () => {
  it('updates wins, XP, level and match history when a registered player wins', async () => {
    const db = server.db;
    const user = await db.getUserByUsername('NeonRacer');
    expect(user).toBeDefined();

    await db.recordMatchConclusion({
      roomCode: 'TEST1',
      mapId: 'classic-metro',
      mode: 'PRIVATE',
      startedAt: Date.now() - 600_000,
      finishedAt: Date.now(),
      participants: [{ userId: user!.id, placement: 1, isWinner: true, netWorth: 12_500, propertiesBought: 9 }],
    });

    const refreshed = await db.getUserByUsername('NeonRacer');
    expect(refreshed!.matches_played).toBe(1);
    expect(refreshed!.wins).toBe(1);
    expect(refreshed!.losses).toBe(0);
    expect(refreshed!.xp).toBe(100); // XP_PER_WIN
    expect(refreshed!.level).toBe(2); // 50*(2-1)^2 = 50 ≤ 100
    expect(refreshed!.highest_net_worth).toBe(12_500);
    expect(refreshed!.properties_bought).toBe(9);

    const history = await db.getMatchHistory(user!.id, 10);
    expect(history).toHaveLength(1);
    expect(history[0]!.mapId).toBe('classic-metro');
    expect(history[0]!.isWinner).toBe(true);
    expect(history[0]!.durationSeconds).toBeGreaterThanOrEqual(590);

    const board = await db.getLeaderboard('wins', 10);
    expect(board.some((row) => row.userId === user!.id && row.wins === 1)).toBe(true);
  });

  it('records losses for non-winners and computes win rate', async () => {
    const db = server.db;
    const loser = await db.createUser({
      username: 'RunnerUp',
      emailDisplay: 'runner@example.com',
      passwordSalt: 'x',
      passwordHash: 'y',
    });
    await db.recordMatchConclusion({
      roomCode: 'TEST2',
      mapId: 'corporate-empire',
      mode: 'PUBLIC_MATCH',
      startedAt: Date.now() - 60_000,
      finishedAt: Date.now(),
      participants: [{ userId: loser.id, placement: 2, isWinner: false, netWorth: 300, propertiesBought: 2 }],
    });

    const refreshed = await db.getUserById(loser.id);
    expect(refreshed!.losses).toBe(1);
    expect(refreshed!.wins).toBe(0);
    expect(refreshed!.xp).toBe(25); // XP_PER_MATCH

    const board = await db.getLeaderboard('winrate', 100);
    const row = board.find((r) => r.userId === loser.id);
    expect(row).toBeUndefined(); // needs ≥5 matches to qualify for winrate board
  });
});

describe('SQLite ↔ PostgreSQL adapter contract (direct)', () => {
  it('runs the full user lifecycle on a fresh SQLite database', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'capitalloop-sqlite-'));
    const adapter = await createSqlAdapter({
      databaseUrl: '',
      sqliteFile: path.join(dir, 'test.db'),
      logger: testLogger,
    });
    const db = new AppDatabase(adapter, testLogger);
    await db.init();

    const created = await db.createUser({
      username: 'AdapterUser',
      emailDisplay: 'adapter@example.com',
      passwordSalt: 's',
      passwordHash: 'h',
    });
    expect(created.id).toBeTruthy();

    const byName = await db.getUserByUsername('adapteruser');
    expect(byName!.id).toBe(created.id);

    const byEmail = await db.getUserByEmail('ADAPTER@example.com');
    expect(byEmail!.id).toBe(created.id);

    const count = await db.countUsers();
    expect(count).toBe(1);

    await db.close();
    rmSync(dir, { recursive: true, force: true });
  });
});
