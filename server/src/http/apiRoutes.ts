import { randomBytes } from 'node:crypto';
import { readFile, mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Router, type Request, type Response } from 'express';
import { AuthService, SESSION_TTL_MS } from '../services/authService';
import { AppDatabase } from '../services/db/database';
import { SlidingWindowRateLimiter } from '../security/rateLimiter';
import type { Logger } from '../services/logger';

const AVATAR_MAX_BYTES = 1_000_000; // hard server cap 1 MB (client compresses to ~100-300 KB)
const AVATAR_REF_REGEX = /^[a-zA-Z0-9_-]+\.(webp|jpe?g|png)$/;

const WEBP_MAGIC = /RIFF[\s\S]{4}WEBP/; // [\s\S]: RIFF size fields can contain newline bytes
const JPEG_MAGIC_PREFIX = Buffer.from([0xff, 0xd8, 0xff]);
const PNG_MAGIC_PREFIX = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

export function createApiRouter(deps: {
  auth: AuthService;
  db: AppDatabase;
  logger: Logger;
  avatarsDir: string;
  isProduction: boolean;
}): Router {
  const { auth, db, logger, avatarsDir, isProduction } = deps;
  const router = Router();

  const authBurstLimiter = new SlidingWindowRateLimiter(12, 60_000);
  const resetBurstLimiter = new SlidingWindowRateLimiter(5, 15 * 60_000);

  const requireAuth = async (req: Request, res: Response): Promise<string | null> => {
    const token = auth.extractSessionToken(req);
    const profile = await auth.resolveUserFromToken(token);
    if (!profile) {
      res.status(401).json({ ok: false, code: 'UNAUTHORIZED', error: 'Please log in again.' });
      return null;
    }
    return profile.id;
  };

  // ---- Auth -----------------------------------------------------------------

  router.post('/auth/signup', (req, res) => {
    void (async () => {
      const ip = req.ip ?? 'unknown';
      if (!authBurstLimiter.consume(`signup:${ip}`).allowed) {
        res.status(429).json({ ok: false, code: 'RATE_LIMITED', error: 'Too many attempts. Try again shortly.' });
        return;
      }
      const body = (req.body ?? {}) as { username?: string; email?: string; password?: string };
      const result = await auth.signup(
        String(body.username ?? ''),
        String(body.email ?? ''),
        String(body.password ?? ''),
      );
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      auth.setSessionCookie(res, result.data.token, isProduction);
      res.status(201).json({ ok: true, data: { user: result.data.profile } });
    })();
  });

  router.post('/auth/login', (req, res) => {
    void (async () => {
      const ip = req.ip ?? 'unknown';
      if (!authBurstLimiter.consume(`login:${ip}`).allowed) {
        res.status(429).json({ ok: false, code: 'RATE_LIMITED', error: 'Too many attempts. Try again shortly.' });
        return;
      }
      const body = (req.body ?? {}) as { identifier?: string; password?: string };
      const result = await auth.login(String(body.identifier ?? ''), String(body.password ?? ''));
      if (!result.ok) {
        res.status(401).json({ ok: false, code: result.code, error: result.error });
        return;
      }
      auth.setSessionCookie(res, result.data.token, isProduction);
      res.json({ ok: true, data: { user: result.data.profile } });
    })();
  });

  router.post('/auth/reset-password', (req, res) => {
    void (async () => {
      const ip = req.ip ?? 'unknown';
      if (!resetBurstLimiter.consume(`reset:${ip}`).allowed) {
        res.status(429).json({
          ok: false,
          code: 'RATE_LIMITED',
          error: 'Too many reset attempts. Please try again in 15 minutes.',
        });
        return;
      }
      const body = (req.body ?? {}) as {
        username?: string;
        email?: string;
        newPassword?: string;
      };
      const result = await auth.resetPasswordInApp(
        String(body.username ?? ''),
        String(body.email ?? ''),
        String(body.newPassword ?? ''),
      );
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      auth.clearSessionCookie(res);
      res.json({ ok: true, data: { reset: true } });
    })();
  });

  router.post('/auth/logout', (req, res) => {
    void (async () => {
      const token = auth.extractSessionToken(req);
      if (token) {
        await auth.logout(token);
      }
      auth.clearSessionCookie(res);
      res.json({ ok: true, data: { loggedOut: true } });
    })();
  });

  router.get('/auth/me', (req, res) => {
    void (async () => {
      const token = auth.extractSessionToken(req);
      const profile = await auth.resolveUserFromToken(token);
      if (!profile) {
        res.status(401).json({ ok: false, code: 'UNAUTHORIZED', error: 'Not logged in.' });
        return;
      }
      res.json({ ok: true, data: { user: profile, sessionTtlMs: SESSION_TTL_MS } });
    })();
  });

  // ---- Profile -----------------------------------------------------------------

  router.get('/profile', (req, res) => {
    void (async () => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      const full = await auth.getProfileWithHistory(userId);
      if (!full) {
        res.status(404).json({ ok: false, code: 'NOT_FOUND', error: 'Profile not found.' });
        return;
      }
      res.json({ ok: true, data: full });
    })();
  });

  const handleDeleteAccount = async (req: Request, res: Response): Promise<void> => {
    const userId = await requireAuth(req, res);
    if (!userId) return;

    const ip = req.ip ?? 'unknown';
    if (!authBurstLimiter.consume(`delete:${ip}`).allowed) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Too many attempts. Try again shortly.',
      });
      return;
    }

    const body = (req.body ?? {}) as { password?: string };
    const result = await auth.deleteAccount(userId, String(body.password ?? ''));
    if (!result.ok) {
      const status = result.code === 'INVALID_PASSWORD' ? 401 : 400;
      res.status(status).json({ ok: false, code: result.code, error: result.error });
      return;
    }

    if (result.data.avatarRef && AVATAR_REF_REGEX.test(result.data.avatarRef)) {
      await unlink(path.join(avatarsDir, result.data.avatarRef)).catch(() => undefined);
    }

    auth.clearSessionCookie(res);
    logger.info('User account deleted', { userId });
    res.json({ ok: true, data: { deleted: true } });
  };

  router.post('/profile/delete', (req, res) => {
    void handleDeleteAccount(req, res);
  });

  router.delete('/profile', (req, res) => {
    void handleDeleteAccount(req, res);
  });

  router.post('/profile/avatar', (req, res) => {
    void (async () => {
      const userId = await requireAuth(req, res);
      if (!userId) return;

      const ip = req.ip ?? 'unknown';
      if (!authBurstLimiter.consume(`avatar:${ip}`).allowed) {
        res.status(429).json({ ok: false, code: 'RATE_LIMITED', error: 'Too many uploads. Try again shortly.' });
        return;
      }

      const body = (req.body ?? {}) as { image?: string };
      const dataUrl = String(body.image ?? '');

      const match = /^data:image\/(webp|jpeg|jpg|png);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        res.status(400).json({
          ok: false,
          code: 'INVALID_IMAGE',
          error: 'Send a WebP, JPEG or PNG image as a data URL.',
        });
        return;
      }

      let bytes: Buffer;
      try {
        bytes = Buffer.from(match[2] ?? '', 'base64');
      } catch {
        res.status(400).json({ ok: false, code: 'INVALID_IMAGE', error: 'Malformed image payload.' });
        return;
      }

      if (bytes.length === 0 || bytes.length > AVATAR_MAX_BYTES) {
        res.status(400).json({
          ok: false,
          code: 'IMAGE_TOO_LARGE',
          error: `Image must be under ${Math.round(AVATAR_MAX_BYTES / 1000)} KB (client compresses automatically).`,
        });
        return;
      }

      // Magic-byte validation — reject anything that is not a real image.
      const isWebp = bytes.length > 12 && WEBP_MAGIC.test(bytes.subarray(0, 16).toString('latin1'));
      const isJpeg = bytes.subarray(0, 3).equals(JPEG_MAGIC_PREFIX);
      const isPng = bytes.subarray(0, 4).equals(PNG_MAGIC_PREFIX);
      if (!isWebp && !isJpeg && !isPng) {
        res.status(400).json({ ok: false, code: 'INVALID_IMAGE', error: 'File is not a valid WebP/JPEG/PNG image.' });
        return;
      }

      const ext = isWebp ? 'webp' : isJpeg ? 'jpg' : 'png';
      const ref = `${userId.replace(/[^a-zA-Z0-9-]/g, '')}-${randomBytes(4).toString('hex')}.${ext}`;

      try {
        await mkdir(avatarsDir, { recursive: true });
        await writeFile(path.join(avatarsDir, ref), bytes);

        const user = await db.getUserById(userId);
        const oldRef = user?.avatar_ref ?? null;
        await db.setUserAvatar(userId, ref);
        if (oldRef && AVATAR_REF_REGEX.test(oldRef) && oldRef !== ref) {
          await unlink(path.join(avatarsDir, oldRef)).catch(() => undefined);
        }
      } catch (err) {
        logger.error('Avatar upload failed', {
          error: err instanceof Error ? err.message : String(err),
        });
        res.status(500).json({ ok: false, code: 'UPLOAD_FAILED', error: 'Could not save the image.' });
        return;
      }

      res.json({ ok: true, data: { avatarUrl: `/api/avatars/${ref}` } });
    })();
  });

  // ---- Avatars (public, immutable) ---------------------------------------------

  router.get('/avatars/:ref', (req, res) => {
    const ref = String(req.params.ref ?? '');
    if (!AVATAR_REF_REGEX.test(ref)) {
      res.status(400).json({ ok: false, error: 'Invalid avatar reference.' });
      return;
    }
    const ext = ref.split('.').pop();
    const type = ext === 'webp' ? 'image/webp' : ext === 'png' ? 'image/png' : 'image/jpeg';
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Type', type);
    void readFile(path.join(avatarsDir, ref)).then(
      (data) => res.send(data),
      () => {
        res.status(404).json({ ok: false, error: 'Avatar not found.' });
      },
    );
  });

  // ---- Leaderboard ---------------------------------------------------------------

  router.get('/leaderboard', (req, res) => {
    void (async () => {
      const sortRaw = String(req.query.sort ?? 'wins');
      const sort = sortRaw === 'xp' || sortRaw === 'winrate' ? sortRaw : 'wins';
      const limitRaw = Number.parseInt(String(req.query.limit ?? '50'), 10);
      const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 50;

      const rows = await db.getLeaderboard(sort, limit);

      const token = auth.extractSessionToken(req);
      const profile = await auth.resolveUserFromToken(token);
      const myRank = profile ? await db.getUserRank(profile.id, sort) : null;

      res.json({
        ok: true,
        data: {
          sort,
          rows,
          me: profile ? { userId: profile.id, rank: myRank } : null,
          totalPlayers: await db.countUsers(),
        },
      });
    })();
  });

  return router;
}
