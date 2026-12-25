import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { ClientToServerEvents, ServerToClientEvents } from '@capitalloop/shared';
import compression from 'compression';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { Server } from 'socket.io';
import type { ServerConfig } from './config';
import { GameController } from './game/gameController';
import { createApiRouter } from './http/apiRoutes';
import { createErrorHandler } from './middleware/errorHandler';
import { createHttpRateLimitMiddleware } from './middleware/httpRateLimit';
import { MatchmakingManager } from './rooms/matchmakingManager';
import { RoomManager } from './rooms/roomManager';
import { roomCodeSchema } from './security/validators';
import { AuthService } from './services/authService';
import { AppDatabase } from './services/db/database';
import { createSqlAdapter } from './services/db/sqlAdapter';
import { createLogger, type Logger } from './services/logger';
import { FilePersistenceService } from './services/persistenceService';
import { StatsService } from './services/statsService';
import { registerSocketHandlers } from './sockets/registerHandlers';
import { renderSpaHtml } from './seo/spaSeo';

export interface CapitalLoopServerInstance {
  app: Express;
  httpServer: http.Server;
  io: Server<ClientToServerEvents, ServerToClientEvents>;
  roomManager: RoomManager;
  matchmakingManager: MatchmakingManager;
  gameController: GameController;
  logger: Logger;
  db: AppDatabase;
  init: () => Promise<void>;
  close: () => Promise<void>;
}

export async function createCapitalLoopServer(
  config: ServerConfig,
): Promise<CapitalLoopServerInstance> {
  const logger = createLogger(config.logLevel, config.nodeEnv === 'test');
  const app = express();
  const isProduction = config.nodeEnv === 'production';

  if (isProduction && !process.env.JWT_SECRET) {
    logger.warn(
      'JWT_SECRET is not set — an ephemeral secret was generated. ' +
        'Logged-in sessions will NOT survive server restarts. Set JWT_SECRET in the environment.',
    );
  }

  if (config.trustProxy > 0) {
    app.set('trust proxy', config.trustProxy);
  }

  app.disable('x-powered-by');

  const allowedOrigins = config.clientOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", 'ws:', 'wss:', ...allowedOrigins.filter((o) => o !== '*')],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );

  app.use(
    cors({
      origin: allowedOrigins.length > 0 ? allowedOrigins : true,
      credentials: true,
    }),
  );

  // HTTP compression (gzip/brotli) — keeps payloads light on low-tier hosting.
  app.use(compression());

  app.use(express.json({ limit: '2mb' }));

  const persistence = new FilePersistenceService(config.dataDir, config.enablePersistence, logger);
  const roomManager = new RoomManager(config, persistence, logger);
  const matchmakingManager = new MatchmakingManager(roomManager, config.matchmakingEnabled);

  // ---- Database, auth & stats ------------------------------------------------
  const avatarsDir = path.join(config.dataDir, 'avatars');
  let database: AppDatabase;
  let authService: AuthService;
  try {
    const adapter = await createSqlAdapter({
      databaseUrl: config.databaseUrl,
      sqliteFile: config.sqliteDbFile,
      logger,
    });
    database = new AppDatabase(adapter, logger);
    authService = new AuthService(database, config.jwtSecret);
  } catch (err) {
    logger.error('Failed to initialize database adapter', {
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
  const statsService = new StatsService(database, logger);

  const httpServer = http.createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: allowedOrigins.length > 0 ? allowedOrigins : true,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
    pingInterval: 20_000,
    pingTimeout: 25_000,
    maxHttpBufferSize: 128 * 102,
    // Per-message WebSocket compression to cut sync payload sizes.
    perMessageDeflate: {
      threshold: 1024,
    },
  });

  const gameController = new GameController(io, roomManager, logger);
  const stopSocketIntervals = registerSocketHandlers(
    io,
    roomManager,
    matchmakingManager,
    gameController,
    config,
    logger,
    {
      resolveSocketUserId: (cookieHeader) => {
        const token = authService.parseSessionCookie(cookieHeader);
        return authService.resolveUserIdFromTokenSync(token);
      },
      onMatchConcluded: (roomCode, record, gameState) => {
        statsService.recordMatchConclusion(record, gameState);
      },
    },
  );

  app.use(
    '/api',
    createHttpRateLimitMiddleware(config.rateLimitMaxHttpRequests, config.rateLimitWindowMs),
  );
  app.use(
    '/api',
    createApiRouter({
      auth: authService,
      db: database,
      logger,
      avatarsDir,
      isProduction,
    }),
  );

  // Health probe for Railway / reverse proxy / Docker
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'capitalloop-server',
      mode: 'private-rooms-only',
      features: {
        privateRooms: true,
        bots: true,
        quickMatch: config.matchmakingEnabled,
        boards: 3,
        accounts: true,
        leaderboard: true,
      },
      timestamp: Date.now(),
    });
  });

 // SEO: robots.txt — served both in dev (client not yet built) and in prod.
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Allow: /leaderboard',
        'Allow: /how-to-play',
        'Allow: /rules',
        'Allow: /faq',
        'Allow: /privacy',
        'Allow: /terms',
        'Allow: /about',
        'Allow: /contact',
        'Allow: /disclaimer',
        'Disallow: /join/',
        'Disallow: /room/',
        'Disallow: /profile',
        'Disallow: /auth',
        'Sitemap: https://playcapitalloop.xyz/sitemap.xml',
      ].join('\n'),
    );
  });

  // SEO: sitemap.xml — explicit route so crawlers always find it even in dev mode.
  app.get('/sitemap.xml', (_req, res) => {
    res.type('application/xml');
    res.send(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        '  <url><loc>https://playcapitalloop.xyz/</loc><lastmod>2026-12-11</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>',
        '  <url><loc>https://playcapitalloop.xyz/leaderboard</loc><lastmod>2026-12-11</lastmod><changefreq>daily</changefreq><priority>0.9</priority></url>',
        '  <url><loc>https://playcapitalloop.xyz/how-to-play</loc><lastmod>2026-12-11</lastmod><changefreq>monthly</changefreq><priority>0.9</priority></url>',
        '  <url><loc>https://playcapitalloop.xyz/rules</loc><lastmod>2026-12-11</lastmod><changefreq>monthly</changefreq><priority>0.9</priority></url>',
        '  <url><loc>https://playcapitalloop.xyz/faq</loc><lastmod>2026-12-11</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>',
        '  <url><loc>https://playcapitalloop.xyz/about</loc><lastmod>2026-12-11</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>',
        '  <url><loc>https://playcapitalloop.xyz/privacy</loc><lastmod>2026-12-11</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>',
        '  <url><loc>https://playcapitalloop.xyz/terms</loc><lastmod>2026-12-11</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>',
        '  <url><loc>https://playcapitalloop.xyz/disclaimer</loc><lastmod>2026-12-11</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>',
        '  <url><loc>https://playcapitalloop.xyz/contact</loc><lastmod>2026-12-11</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>',
        '</urlset>',
      ].join('\n'),
    );
  });

  // Strict single-code invite check (NO public room listing or player disclosure)
  app.get('/api/rooms/:roomCode/validate', (req, res) => {
    const parsed = roomCodeSchema.safeParse(req.params.roomCode);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        exists: false,
        joinable: false,
        reason: 'Invalid 5-character private room code.',
      });
      return;
    }

    const status = roomManager.validateInviteCode(parsed.data);
    res.json({ ok: true, ...status });
  });

  // Explicit 404 for any other /api route (guarantees /api/rooms & /api/matchmaking stay blocked)
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, code: 'NOT_FOUND', error: 'Endpoint not found.' });
  });

  // Serve compiled Vite SPA in production with per-route SEO meta injection.
  if (fs.existsSync(config.clientDistPath)) {
    const indexHtml = fs.readFileSync(path.join(config.clientDistPath, 'index.html'), 'utf8');

    // Vite emits content-hashed immutable assets under /assets.
    app.use(
      '/assets',
      express.static(path.join(config.clientDistPath, 'assets'), {
        fallthrough: false,
        maxAge: '1y',
        immutable: true,
      }),
    );
    // Other static files (favicon-level public assets) stay short-cached.
    app.use(
      express.static(config.clientDistPath, {
        maxAge: '1h',
        index: false,
      }),
    );

    app.get('*', (req, res) => {
      const rendered = renderSpaHtml(indexHtml, req.path);
      // In-game, unknown or non-SEO routes get the default index.
      res.type('html').send(rendered ?? indexHtml);
    });
  }

  app.use(createErrorHandler(logger, isProduction));

  return {
    app,
    httpServer,
    io,
    roomManager,
    matchmakingManager,
    gameController,
    logger,
    db: database,
    init: async () => {
      await database.init();
      await roomManager.init();
    },
    close: async () => {
      stopSocketIntervals();
      gameController.shutdown();
      await roomManager.shutdown();
      await database.close();
      await new Promise<void>((resolve) => {
        io.close(() => {
          if (httpServer.listening) {
            httpServer.close(() => resolve());
          } else {
            resolve();
          }
        });
      });
    },
  };
}
