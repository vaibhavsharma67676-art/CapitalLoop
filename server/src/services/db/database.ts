/**
 * CapitalLoop persistent database — accounts, sessions, stats, match history,
 * and live server-authoritative leaderboard records for online match bots.
 *
 * All ranking/statistics values are written EXCLUSIVELY by the server when a
 * match officially concludes (RoomManager IN_GAME → FINISHED transition);
 * no client payload can ever touch them.
 */
import { randomUUID } from 'node:crypto';
import type { Logger } from '../logger';
import type { SqlAdapter } from './sqlAdapter';

/** XP awarded when a player wins a concluded match. */
export const XP_PER_WIN = 100;
/** XP awarded to every player who completes a concluded match. */
export const XP_PER_MATCH = 25;

/** Level curve: level L requires cumulative XP ≥ 50 * (L-1)^2. */
export function levelForXp(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;
}

export interface PublicUserProfile {
  id: string;
  username: string;
  avatarUrl: string | null;
  xp: number;
  level: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  highestNetWorth: number;
  propertiesBought: number;
  createdAt: number;
}

export interface LeaderboardRow {
  rank: number;
  userId: string;
  username: string;
  avatarUrl: string | null;
  level: number;
  xp: number;
  wins: number;
  losses: number;
  matchesPlayed: number;
  winRate: number;
}

export interface MatchHistoryRow {
  matchId: string;
  mapId: string;
  mode: string;
  playerCount: number;
  placement: number;
  isWinner: boolean;
  netWorth: number;
  propertiesBought: number;
  finishedAt: number;
  durationSeconds: number;
}

export interface OnlineBotMatchResultInput {
  nickname: string;
  isWinner: boolean;
  netWorth: number;
  propertiesBought: number;
}

interface UserRow {
  id: string;
  username: string;
  username_lower: string;
  email_lower: string;
  email_display: string;
  password_salt: string;
  password_hash: string;
  avatar_ref: string | null;
  xp: number;
  level: number;
  matches_played: number;
  wins: number;
  losses: number;
  highest_net_worth: number;
  properties_bought: number;
  created_at: number;
}

interface OnlineBotStatRow {
  id: string;
  username: string;
  username_lower: string;
  xp: number;
  level: number;
  matches_played: number;
  wins: number;
  losses: number;
  highest_net_worth: number;
  properties_bought: number;
  updated_at: number;
}

interface SessionRow {
  token_hash: string;
  user_id: string;
  expires_at: number;
}

interface InitialOnlineBotSeed {
  id: string;
  username: string;
  wins: number;
  losses: number;
}

/**
 * Baseline Top-10 live records for Play Online human-like bots.
 * Top 5 continue directly from the existing leaderboard records; all rows live
 * in `online_bot_stats` and auto-increment after every concluded Play Online match.
 */
const INITIAL_ONLINE_BOT_SEED: readonly InitialOnlineBotSeed[] = [
  { id: 'cl-top-aarav', username: 'Aarav', wins: 314, losses: 222 },
  { id: 'cl-top-rohan', username: 'Rohan', wins: 289, losses: 229 },
  { id: 'cl-top-priya', username: 'Priya', wins: 272, losses: 232 },
  { id: 'cl-top-kabir', username: 'Kabir', wins: 253, losses: 236 },
  { id: 'cl-top-sneha', username: 'Sneha', wins: 225, losses: 223 },
  { id: 'cl-top-maya', username: 'Maya', wins: 198, losses: 204 },
  { id: 'cl-top-arjun', username: 'Arjun', wins: 174, losses: 189 },
  { id: 'cl-top-diya', username: 'Diya', wins: 151, losses: 173 },
  { id: 'cl-top-vivaan', username: 'Vivaan', wins: 128, losses: 156 },
  { id: 'cl-top-ananya', username: 'Ananya', wins: 106, losses: 138 },
];

const DDL: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    username_lower TEXT NOT NULL UNIQUE,
    email_lower TEXT NOT NULL UNIQUE,
    email_display TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    avatar_ref TEXT,
    xp INTEGER NOT NULL DEFAULT 0,
    level INTEGER NOT NULL DEFAULT 1,
    matches_played INTEGER NOT NULL DEFAULT 0,
    wins INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    highest_net_worth BIGINT NOT NULL DEFAULT 0,
    properties_bought INTEGER NOT NULL DEFAULT 0,
    created_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS online_bot_stats (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    username_lower TEXT NOT NULL UNIQUE,
    xp INTEGER NOT NULL DEFAULT 0,
    level INTEGER NOT NULL DEFAULT 1,
    matches_played INTEGER NOT NULL DEFAULT 0,
    wins INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    highest_net_worth BIGINT NOT NULL DEFAULT 0,
    properties_bought INTEGER NOT NULL DEFAULT 0,
    updated_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at BIGINT NOT NULL,
    expires_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS matches (
    id TEXT PRIMARY KEY,
    room_code TEXT,
    map_id TEXT NOT NULL,
    mode TEXT NOT NULL,
    player_count INTEGER NOT NULL,
    winner_user_id TEXT,
    started_at BIGINT NOT NULL,
    finished_at BIGINT NOT NULL,
    duration_seconds INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS match_participants (
    id TEXT PRIMARY KEY,
    match_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    placement INTEGER NOT NULL,
    is_winner INTEGER NOT NULL,
    net_worth BIGINT NOT NULL,
    properties_bought INTEGER NOT NULL,
    finished_at BIGINT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_wins ON users (wins DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_users_xp ON users (xp DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_online_bot_stats_wins ON online_bot_stats (wins DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_online_bot_stats_xp ON online_bot_stats (xp DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires ON auth_sessions (expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_participants_user ON match_participants (user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_participants_match ON match_participants (match_id)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_finished ON matches (finished_at DESC)`,
];

const POSTGRES_BIGINT_MIGRATIONS: readonly string[] = [
  'ALTER TABLE users ALTER COLUMN created_at TYPE BIGINT',
  'ALTER TABLE users ALTER COLUMN highest_net_worth TYPE BIGINT',
  'ALTER TABLE online_bot_stats ALTER COLUMN highest_net_worth TYPE BIGINT',
  'ALTER TABLE online_bot_stats ALTER COLUMN updated_at TYPE BIGINT',
  'ALTER TABLE auth_sessions ALTER COLUMN created_at TYPE BIGINT',
  'ALTER TABLE auth_sessions ALTER COLUMN expires_at TYPE BIGINT',
  'ALTER TABLE matches ALTER COLUMN started_at TYPE BIGINT',
  'ALTER TABLE matches ALTER COLUMN finished_at TYPE BIGINT',
  'ALTER TABLE match_participants ALTER COLUMN net_worth TYPE BIGINT',
  'ALTER TABLE match_participants ALTER COLUMN finished_at TYPE BIGINT',
];

export class AppDatabase {
  constructor(
    private readonly adapter: SqlAdapter,
    private readonly logger: Logger,
  ) {}

  async init(): Promise<void> {
    for (const statement of DDL) {
      await this.adapter.exec(statement);
    }
    if (this.adapter.kind === 'postgres') {
      for (const migration of POSTGRES_BIGINT_MIGRATIONS) {
        await this.adapter.exec(migration);
      }
    }
    await this.seedInitialOnlineBots();
    await this.sweepExpiredSessions();
  }

  async close(): Promise<void> {
    await this.adapter.close();
  }

  private async seedInitialOnlineBots(): Promise<void> {
    const now = Date.now();
    for (const seed of INITIAL_ONLINE_BOT_SEED) {
      const usernameLower = seed.username.toLowerCase();
      const existing = await this.adapter.get<{ id: string }>(
        'SELECT id FROM online_bot_stats WHERE username_lower = ?',
        [usernameLower],
      );
      if (existing) continue;

      const matchesPlayed = seed.wins + seed.losses;
      const xp = seed.wins * XP_PER_WIN + seed.losses * XP_PER_MATCH;
      const level = levelForXp(xp);

      await this.adapter.run(
        `INSERT INTO online_bot_stats
         (id, username, username_lower, xp, level, matches_played, wins, losses, highest_net_worth, properties_bought, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          seed.id,
          seed.username,
          usernameLower,
          xp,
          level,
          matchesPlayed,
          seed.wins,
          seed.losses,
          0,
          0,
          now,
        ],
      );
    }
  }

  private async sweepExpiredSessions(): Promise<void> {
    await this.adapter.run('DELETE FROM auth_sessions WHERE expires_at < ?', [Date.now()]);
  }

  // ---- users ---------------------------------------------------------------

  async createUser(input: {
    username: string;
    emailDisplay: string;
    passwordSalt: string;
    passwordHash: string;
  }): Promise<UserRow> {
    const row: UserRow = {
      id: randomUUID(),
      username: input.username,
      username_lower: input.username.toLowerCase(),
      email_lower: input.emailDisplay.toLowerCase(),
      email_display: input.emailDisplay,
      password_salt: input.passwordSalt,
      password_hash: input.passwordHash,
      avatar_ref: null,
      xp: 0,
      level: 1,
      matches_played: 0,
      wins: 0,
      losses: 0,
      highest_net_worth: 0,
      properties_bought: 0,
      created_at: Date.now(),
    };
    await this.adapter.run(
      `INSERT INTO users (id, username, username_lower, email_lower, email_display, password_salt, password_hash, avatar_ref, xp, level, matches_played, wins, losses, highest_net_worth, properties_bought, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.id,
        row.username,
        row.username_lower,
        row.email_lower,
        row.email_display,
        row.password_salt,
        row.password_hash,
        row.avatar_ref,
        row.xp,
        row.level,
        row.matches_played,
        row.wins,
        row.losses,
        row.highest_net_worth,
        row.properties_bought,
        row.created_at,
      ],
    );
    return row;
  }

  async getUserByUsername(username: string): Promise<UserRow | undefined> {
    return this.adapter.get<UserRow>('SELECT * FROM users WHERE username_lower = ?', [
      username.toLowerCase(),
    ]);
  }

  async getUserByEmail(email: string): Promise<UserRow | undefined> {
    return this.adapter.get<UserRow>('SELECT * FROM users WHERE email_lower = ?', [
      email.toLowerCase(),
    ]);
  }

  async getUserById(id: string): Promise<UserRow | undefined> {
    return this.adapter.get<UserRow>('SELECT * FROM users WHERE id = ?', [id]);
  }

  async setUserAvatar(userId: string, avatarRef: string | null): Promise<void> {
    await this.adapter.run('UPDATE users SET avatar_ref = ? WHERE id = ?', [avatarRef, userId]);
  }

  async updateUserPassword(
    userId: string,
    passwordSalt: string,
    passwordHash: string,
  ): Promise<void> {
    await this.adapter.run(
      'UPDATE users SET password_salt = ?, password_hash = ? WHERE id = ?',
      [passwordSalt, passwordHash, userId],
    );
  }

  async deleteUserAccount(userId: string): Promise<string | null> {
    const existing = await this.getUserById(userId);
    const avatarRef = existing?.avatar_ref ?? null;

    await this.adapter.run('DELETE FROM auth_sessions WHERE user_id = ?', [userId]);
    await this.adapter.run('DELETE FROM match_participants WHERE user_id = ?', [userId]);
    await this.adapter.run('UPDATE matches SET winner_user_id = NULL WHERE winner_user_id = ?', [
      userId,
    ]);
    await this.adapter.run('DELETE FROM users WHERE id = ?', [userId]);

    return avatarRef;
  }

  // ---- auth sessions ---------------------------------------------------------

  async createSession(tokenHash: string, userId: string, expiresAt: number): Promise<void> {
    await this.adapter.run(
      'INSERT INTO auth_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
      [tokenHash, userId, Date.now(), expiresAt],
    );
  }

  async getSession(tokenHash: string): Promise<SessionRow | undefined> {
    return this.adapter.get<SessionRow>(
      'SELECT token_hash, user_id, expires_at FROM auth_sessions WHERE token_hash = ?',
      [tokenHash],
    );
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.adapter.run('DELETE FROM auth_sessions WHERE token_hash = ?', [tokenHash]);
  }

  async deleteUserSessions(userId: string): Promise<void> {
    await this.adapter.run('DELETE FROM auth_sessions WHERE user_id = ?', [userId]);
  }

  // ---- match conclusion (server-authoritative only) ---------------------------

  async recordMatchConclusion(input: {
    roomCode: string;
    mapId: string;
    mode: string;
    startedAt: number;
    finishedAt: number;
    participants: Array<{
      userId: string;
      placement: number;
      isWinner: boolean;
      netWorth: number;
      propertiesBought: number;
    }>;
  }): Promise<void> {
    const winner = input.participants.find((p) => p.isWinner) ?? null;
    const matchId = randomUUID();
    const durationSeconds = Math.max(0, Math.round((input.finishedAt - input.startedAt) / 1000));

    await this.adapter.run(
      `INSERT INTO matches (id, room_code, map_id, mode, player_count, winner_user_id, started_at, finished_at, duration_seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        matchId,
        input.roomCode,
        input.mapId,
        input.mode,
        input.participants.length,
        winner ? winner.userId : null,
        input.startedAt,
        input.finishedAt,
        durationSeconds,
      ],
    );

    for (const participant of input.participants) {
      await this.adapter.run(
        `INSERT INTO match_participants (id, match_id, user_id, placement, is_winner, net_worth, properties_bought, finished_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          randomUUID(),
          matchId,
          participant.userId,
          participant.placement,
          participant.isWinner ? 1 : 0,
          participant.netWorth,
          participant.propertiesBought,
          input.finishedAt,
        ],
      );

      const user = await this.getUserById(participant.userId);
      if (!user) continue;

      const xp = Number(user.xp) + (participant.isWinner ? XP_PER_WIN : XP_PER_MATCH);
      await this.adapter.run(
        `UPDATE users SET
           matches_played = matches_played + 1,
           wins = wins + ?,
           losses = losses + ?,
           xp = ?,
           level = ?,
           highest_net_worth = CASE WHEN highest_net_worth < ? THEN ? ELSE highest_net_worth END,
           properties_bought = properties_bought + ?
         WHERE id = ?`,
        [
          participant.isWinner ? 1 : 0,
          participant.isWinner ? 0 : 1,
          xp,
          levelForXp(xp),
          participant.netWorth,
          participant.netWorth,
          participant.propertiesBought,
          participant.userId,
        ],
      );
    }

    this.logger.info('Match conclusion recorded', {
      matchId,
      roomCode: input.roomCode,
      mapId: input.mapId,
      participants: input.participants.length,
    });
  }

  /**
   * Updates live leaderboard records for Play Online human-like bots after a
   * concluded PUBLIC_MATCH. Private room bots are never passed here.
   */
  async recordOnlineBotResults(
    roomCode: string,
    entries: readonly OnlineBotMatchResultInput[],
  ): Promise<void> {
    if (entries.length === 0) return;
    const now = Date.now();
    const seen = new Set<string>();

    for (const entry of entries) {
      const username = entry.nickname.trim();
      if (!username) continue;
      const usernameLower = username.toLowerCase();
      if (seen.has(usernameLower)) continue;
      seen.add(usernameLower);

      const netWorth = Math.max(0, Math.round(entry.netWorth));
      const propertiesBought = Math.max(0, Math.floor(entry.propertiesBought));
      const xpGain = entry.isWinner ? XP_PER_WIN : XP_PER_MATCH;

      const existing = await this.adapter.get<OnlineBotStatRow>(
        'SELECT * FROM online_bot_stats WHERE username_lower = ?',
        [usernameLower],
      );

      if (existing) {
        const nextXp = Number(existing.xp) + xpGain;
        await this.adapter.run(
          `UPDATE online_bot_stats SET
             matches_played = matches_played + 1,
             wins = wins + ?,
             losses = losses + ?,
             xp = ?,
             level = ?,
             highest_net_worth = CASE WHEN highest_net_worth < ? THEN ? ELSE highest_net_worth END,
             properties_bought = properties_bought + ?,
             updated_at = ?
           WHERE id = ?`,
          [
            entry.isWinner ? 1 : 0,
            entry.isWinner ? 0 : 1,
            nextXp,
            levelForXp(nextXp),
            netWorth,
            netWorth,
            propertiesBought,
            now,
            existing.id,
          ],
        );
      } else {
        const slug = usernameLower.replace(/[^a-z0-9]/g, '') || randomUUID().slice(0, 8);
        const botId = `cl-bot-${slug}`;
        await this.adapter.run(
          `INSERT INTO online_bot_stats
           (id, username, username_lower, xp, level, matches_played, wins, losses, highest_net_worth, properties_bought, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            botId,
            username,
            usernameLower,
            xpGain,
            levelForXp(xpGain),
            1,
            entry.isWinner ? 1 : 0,
            entry.isWinner ? 0 : 1,
            netWorth,
            propertiesBought,
            now,
          ],
        );
      }
    }

    this.logger.info('Online bot leaderboard stats updated', {
      roomCode,
      botsUpdated: seen.size,
    });
  }

  // ---- profile & leaderboard ---------------------------------------------------

  toPublicProfile(row: UserRow): PublicUserProfile {
    return {
      id: row.id,
      username: row.username,
      avatarUrl: row.avatar_ref ? `/api/avatars/${row.avatar_ref}` : null,
      xp: Number(row.xp),
      level: Number(row.level),
      matchesPlayed: Number(row.matches_played),
      wins: Number(row.wins),
      losses: Number(row.losses),
      highestNetWorth: Number(row.highest_net_worth),
      propertiesBought: Number(row.properties_bought),
      createdAt: Number(row.created_at),
    };
  }

  async getMatchHistory(userId: string, limit = 20): Promise<MatchHistoryRow[]> {
    const rows = await this.adapter.all<{
      match_id: string;
      map_id: string;
      mode: string;
      player_count: number;
      placement: number;
      is_winner: number;
      net_worth: number;
      properties_bought: number;
      finished_at: number;
      duration_seconds: number;
    }>(
      `SELECT m.id AS match_id, m.map_id, m.mode, m.player_count, m.duration_seconds, m.finished_at,
              p.placement, p.is_winner, p.net_worth, p.properties_bought
       FROM match_participants p
       JOIN matches m ON m.id = p.match_id
       WHERE p.user_id = ?
       ORDER BY m.finished_at DESC
       LIMIT ?`,
      [userId, limit],
    );
    return rows.map((row) => ({
      matchId: row.match_id,
      mapId: row.map_id,
      mode: row.mode,
      playerCount: Number(row.player_count),
      placement: Number(row.placement),
      isWinner: Number(row.is_winner) === 1,
      netWorth: Number(row.net_worth),
      propertiesBought: Number(row.properties_bought),
      finishedAt: Number(row.finished_at),
      durationSeconds: Number(row.duration_seconds),
    }));
  }

  async getLeaderboard(
    sort: 'wins' | 'xp' | 'winrate',
    limit = 50,
  ): Promise<LeaderboardRow[]> {
    let userSql: string;
    let botSql: string;

    if (sort === 'xp') {
      userSql = 'SELECT * FROM users ORDER BY xp DESC, wins DESC, username_lower ASC LIMIT ?';
      botSql =
        'SELECT * FROM online_bot_stats ORDER BY xp DESC, wins DESC, username_lower ASC LIMIT ?';
    } else if (sort === 'winrate') {
      userSql = `SELECT * FROM users WHERE matches_played >= 5
                 ORDER BY (wins * 1.0 / matches_played) DESC, matches_played DESC, username_lower ASC
                 LIMIT ?`;
      botSql = `SELECT * FROM online_bot_stats WHERE matches_played >= 5
                ORDER BY (wins * 1.0 / matches_played) DESC, matches_played DESC, username_lower ASC
                LIMIT ?`;
    } else {
      userSql =
        'SELECT * FROM users ORDER BY wins DESC, matches_played ASC, username_lower ASC LIMIT ?';
      botSql =
        'SELECT * FROM online_bot_stats ORDER BY wins DESC, matches_played ASC, username_lower ASC LIMIT ?';
    }

    const [dbRows, botRows] = await Promise.all([
      this.adapter.all<UserRow>(userSql, [limit]),
      this.adapter.all<OnlineBotStatRow>(botSql, [limit]),
    ]);

    const liveEntries: Array<Omit<LeaderboardRow, 'rank'>> = dbRows.map((row) => {
      const wins = Number(row.wins);
      const losses = Number(row.losses);
      const matchesPlayed = Number(row.matches_played);
      return {
        userId: row.id,
        username: row.username,
        avatarUrl: row.avatar_ref ? `/api/avatars/${row.avatar_ref}` : null,
        level: Number(row.level),
        xp: Number(row.xp),
        wins,
        losses,
        matchesPlayed,
        winRate: matchesPlayed > 0 ? Math.round((wins / matchesPlayed) * 1000) / 10 : 0,
      };
    });

    const existingNames = new Set(liveEntries.map((entry) => entry.username.toLowerCase()));
    const combined: Array<Omit<LeaderboardRow, 'rank'>> = [...liveEntries];

    for (const bot of botRows) {
      if (existingNames.has(bot.username.toLowerCase())) continue;
      const wins = Number(bot.wins);
      const losses = Number(bot.losses);
      const matchesPlayed = Number(bot.matches_played);
      combined.push({
        userId: bot.id,
        username: bot.username,
        avatarUrl: null,
        level: Number(bot.level),
        xp: Number(bot.xp),
        wins,
        losses,
        matchesPlayed,
        winRate: matchesPlayed > 0 ? Math.round((wins / matchesPlayed) * 1000) / 10 : 0,
      });
    }

    combined.sort((a, b) => {
      if (sort === 'xp') {
        return (
          b.xp - a.xp ||
          b.wins - a.wins ||
          a.username.toLowerCase().localeCompare(b.username.toLowerCase())
        );
      }
      if (sort === 'winrate') {
        const rateA = a.matchesPlayed > 0 ? a.wins / a.matchesPlayed : 0;
        const rateB = b.matchesPlayed > 0 ? b.wins / b.matchesPlayed : 0;
        return (
          rateB - rateA ||
          b.matchesPlayed - a.matchesPlayed ||
          a.username.toLowerCase().localeCompare(b.username.toLowerCase())
        );
      }
      return (
        b.wins - a.wins ||
        a.matchesPlayed - b.matchesPlayed ||
        a.username.toLowerCase().localeCompare(b.username.toLowerCase())
      );
    });

    return combined.slice(0, limit).map((row, index) => ({
      rank: index + 1,
      ...row,
    }));
  }

  async getUserRank(userId: string, sort: 'wins' | 'xp' | 'winrate'): Promise<number | null> {
    const board = await this.getLeaderboard(sort, 5000);
    const index = board.findIndex((row) => row.userId === userId);
    return index === -1 ? null : index + 1;
  }

  async countUsers(): Promise<number> {
    const [totalRow, extraBotsRow] = await Promise.all([
      this.adapter.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM users'),
      this.adapter.get<{ extra: number | string }>(
        `SELECT COUNT(*) AS extra FROM online_bot_stats
         WHERE username_lower NOT IN (SELECT username_lower FROM users)`,
      ),
    ]);
    return Number(totalRow?.total ?? 0) + Number(extraBotsRow?.extra ?? 0);
  }
}
