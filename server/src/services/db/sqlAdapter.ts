/**
 * Lightweight dual-dialect SQL adapter.
 *
 * - Local / self-hosted default: SQLite via the Node built-in `node:sqlite`
 *   module (zero native dependencies, zero setup — file lives in DATA_DIR).
 * - Production: set `DATABASE_URL` to a PostgreSQL URL and the same
 *   code runs on Postgres via the `pg` driver.
 *
 * The SQL used across the app deliberately sticks to the shared dialect
 * subset: TEXT/INTEGER/BIGINT columns, app-generated ids, `?` placeholders
 * (converted to `$n` for Postgres) and millisecond BIGINT timestamps.
 *
 * Note: node:sqlite is loaded via process.getBuiltinModule (so bundlers and
 * test runners never try to resolve it); pg is imported dynamically.
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { DatabaseSync as DatabaseSyncType, SQLInputValue } from 'node:sqlite';
import type { Logger } from '../logger';

export interface SqlAdapter {
  readonly kind: 'sqlite' | 'postgres';
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly unknown[]): Promise<void>;
  get<T>(sql: string, params?: readonly unknown[]): Promise<T | undefined>;
  all<T>(sql: string, params?: readonly unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

function toPgPlaceholders(sql: string): string {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

async function createPostgresAdapter(databaseUrl: string, logger: Logger): Promise<SqlAdapter> {
  // Dynamic import — works in both ESM (tests/dev) and the CJS server build.
  const pgModule = await import('pg');
  pgModule.types.setTypeParser(pgModule.types.builtins.INT8, (val: string) => Number(val));
  const pool = new pgModule.Pool({
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on('error', (err: Error) => {
    logger.error('Postgres pool error', { error: err.message });
  });

  return {
    kind: 'postgres',
    async exec(sql) {
      await pool.query(sql);
    },
    async run(sql, params = []) {
      await pool.query(toPgPlaceholders(sql), [...params]);
    },
    async get(sql, params = []) {
      const res = await pool.query(toPgPlaceholders(sql), [...params]);
      return (res.rows[0] as Record<string, unknown> | undefined) as never;
    },
    async all(sql, params = []) {
      const res = await pool.query(toPgPlaceholders(sql), [...params]);
      return res.rows as never;
    },
    async close() {
      await pool.end();
    },
  };
}

async function createSqliteAdapter(dbFile: string): Promise<SqlAdapter> {
  // Node built-in loaded at runtime (bypasses bundler/test-runner resolution).
  const sqliteModule = process.getBuiltinModule('node:sqlite') as {
    DatabaseSync: new (path: string) => DatabaseSyncType;
  };

  mkdirSync(path.dirname(dbFile), { recursive: true });
  const db = new sqliteModule.DatabaseSync(dbFile);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA busy_timeout = 5000;');

  return {
    kind: 'sqlite',
    async exec(sql) {
      db.exec(sql);
    },
    async run(sql, params = []) {
      db.prepare(sql).run(...(params as SQLInputValue[]));
    },
    async get(sql, params = []) {
      return db.prepare(sql).get(...(params as SQLInputValue[])) as never;
    },
    async all(sql, params = []) {
      return db.prepare(sql).all(...(params as SQLInputValue[])) as never;
    },
    async close() {
      db.close();
    },
  };
}

export async function createSqlAdapter(options: {
  databaseUrl?: string;
  sqliteFile: string;
  logger: Logger;
}): Promise<SqlAdapter> {
  const url = options.databaseUrl?.trim();
  if (url && (url.startsWith('postgres://') || url.startsWith('postgresql://'))) {
    options.logger.info('Database: PostgreSQL (DATABASE_URL)');
    return createPostgresAdapter(url, options.logger);
  }
  options.logger.info('Database: SQLite', { file: options.sqliteFile });
  return createSqliteAdapter(options.sqliteFile);
}
