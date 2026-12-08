import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { ClientToServerEvents, ServerToClientEvents } from '@capitalloop/shared';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { Server } from 'socket.io';
import type { ServerConfig } from './config';
import { GameController } from './game/gameController';
import { createErrorHandler } from './middleware/errorHandler';
import { createHttpRateLimitMiddleware } from './middleware/httpRateLimit';
import { MatchmakingManager } from './rooms/matchmakingManager';
import { RoomManager } from './rooms/roomManager';
import { roomCodeSchema } from './security/validators';
import { createLogger, type Logger } from './services/logger';
import { FilePersistenceService } from './services/persistenceService';
import { registerSocketHandlers } from './sockets/registerHandlers';

export interface CapitalLoopServerInstance {
  app: Express;
  httpServer: http.Server;
  io: Server<ClientToServerEvents, ServerToClientEvents>;
  roomManager: RoomManager;
  matchmakingManager: MatchmakingManager;
  gameController: GameController;
  logger: Logger;
  init: () => Promise<void>;
  close: () => Promise<void>;
}

export function createCapitalLoopServer(config: ServerConfig): CapitalLoopServerInstance {
  const logger = createLogger(config.logLevel, config.nodeEnv === 'test');
  const app = express();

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

  app.use(express.json({ limit: '64kb' }));
  app.use(
    '/api',
    createHttpRateLimitMiddleware(config.rateLimitMaxHttpRequests, config.rateLimitWindowMs),
  );

  const persistence = new FilePersistenceService(config.dataDir, config.enablePersistence, logger);
  const roomManager = new RoomManager(config, persistence, logger);
  const matchmakingManager = new MatchmakingManager(roomManager, config.matchmakingEnabled);

  const httpServer = http.createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: allowedOrigins.length > 0 ? allowedOrigins : true,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
    pingInterval: 20_000,
    pingTimeout: 25_000,
    maxHttpBufferSize: 128 * 1024,
  });

  const gameController = new GameController(io, roomManager, logger);
  const stopSocketIntervals = registerSocketHandlers(
    io,
    roomManager,
    matchmakingManager,
    gameController,
    config,
    logger,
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
        'Allow: /faq',
        'Allow: /privacy',
        'Allow: /terms',
        'Allow: /about',
        'Allow: /contact',
        'Allow: /disclaimer',
        'Disallow: /join/',
        'Disallow: /room/',
        'Sitemap: https://capitalloop.game/sitemap.xml',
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
        '  <url><loc>https://capitalloop.game/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>',
        '  <url><loc>https://capitalloop.game/faq</loc><changefreq>monthly</changefreq><priority>0.8</priority></url>',
        '  <url><loc>https://capitalloop.game/about</loc><changefreq>monthly</changefreq><priority>0.8</priority></url>',
        '  <url><loc>https://capitalloop.game/privacy</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>',
        '  <url><loc>https://capitalloop.game/terms</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>',
        '  <url><loc>https://capitalloop.game/disclaimer</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>',
        '  <url><loc>https://capitalloop.game/contact</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>',
        '</urlset>',
      ].join('\n'),
    );
  });

  // Safe public client configuration (never leaks secrets or private rooms)
  app.get('/api/public-config', (_req, res) => {
    res.json({
      ok: true,
      matchmakingEnabled: config.matchmakingEnabled,
      serverNow: Date.now(),
    });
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

  // Serve compiled Vite SPA in production
  if (fs.existsSync(config.clientDistPath)) {
    app.use(express.static(config.clientDistPath, { maxAge: '1h' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(config.clientDistPath, 'index.html'));
    });
  }

  app.use(createErrorHandler(logger, config.nodeEnv === 'production'));

  return {
    app,
    httpServer,
    io,
    roomManager,
    matchmakingManager,
    gameController,
    logger,
    init: async () => {
      await roomManager.init();
    },
    close: async () => {
      stopSocketIntervals();
      gameController.shutdown();
      await roomManager.shutdown();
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
