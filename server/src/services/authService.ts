import { createHash, randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { hashPassword, verifyPassword } from '../security/passwords';
import { signJwt, verifyJwt } from '../security/jwt';
import {
  AppDatabase,
  type MatchHistoryRow,
  type PublicUserProfile,
} from './db/database';

export const SESSION_COOKIE = 'cl_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const USERNAME_MIN = 3;
const USERNAME_MAX = 18;
const PASSWORD_MIN = 8;
const EMAIL_MAX = 254;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_-]+$/;

export type AuthResult<T> = { ok: true; data: T } | { ok: false; code: string; error: string };

export interface AuthenticatedUser {
  profile: PublicUserProfile;
  token: string;
}

function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

export class AuthService {
  constructor(
    private readonly db: AppDatabase,
    private readonly jwtSecret: string,
  ) {}

  async signup(username: string, email: string, password: string): Promise<AuthResult<AuthenticatedUser>> {
    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (
      cleanUsername.length < USERNAME_MIN ||
      cleanUsername.length > USERNAME_MAX ||
      !USERNAME_REGEX.test(cleanUsername)
    ) {
      return {
        ok: false,
        code: 'INVALID_USERNAME',
        error: 'Username must be 3-18 characters (letters, numbers, _ or -).',
      };
    }
    if (!EMAIL_REGEX.test(cleanEmail) || cleanEmail.length > EMAIL_MAX) {
      return { ok: false, code: 'INVALID_EMAIL', error: 'Please enter a valid email address.' };
    }
    if (password.length < PASSWORD_MIN || password.length > 200) {
      return {
        ok: false,
        code: 'WEAK_PASSWORD',
        error: `Password must be at least ${PASSWORD_MIN} characters.`,
      };
    }

    const [byName, byEmail] = await Promise.all([
      this.db.getUserByUsername(cleanUsername),
      this.db.getUserByEmail(cleanEmail),
    ]);
    if (byName) {
      return { ok: false, code: 'USERNAME_TAKEN', error: 'That username is already taken.' };
    }
    if (byEmail) {
      return { ok: false, code: 'EMAIL_TAKEN', error: 'An account with that email already exists.' };
    }

    const record = await hashPassword(password);
    const user = await this.db.createUser({
      username: cleanUsername,
      emailDisplay: cleanEmail,
      passwordSalt: record.salt,
      passwordHash: record.hash,
    });

    const authed = await this.issueSession(user.id);
    return { ok: true, data: authed };
  }

  async login(identifier: string, password: string): Promise<AuthResult<AuthenticatedUser>> {
    const clean = identifier.trim();
    if (!clean || !password) {
      return { ok: false, code: 'INVALID_CREDENTIALS', error: 'Enter your username/email and password.' };
    }

    const user =
      (clean.includes('@') ? await this.db.getUserByEmail(clean) : undefined) ??
      (await this.db.getUserByUsername(clean));

    if (!user) {
      return { ok: false, code: 'INVALID_CREDENTIALS', error: 'Incorrect username/email or password.' };
    }

    const valid = await verifyPassword(password, user.password_salt, user.password_hash);
    if (!valid) {
      return { ok: false, code: 'INVALID_CREDENTIALS', error: 'Incorrect username/email or password.' };
    }

    const authed = await this.issueSession(user.id);
    return { ok: true, data: authed };
  }

  async resetPasswordInApp(
    username: string,
    email: string,
    newPassword: string,
  ): Promise<AuthResult<{ reset: true }>> {
    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanUsername || !cleanEmail) {
      return {
        ok: false,
        code: 'MISSING_FIELDS',
        error: 'Enter both your username and registered email address.',
      };
    }
    if (!EMAIL_REGEX.test(cleanEmail) || cleanEmail.length > EMAIL_MAX) {
      return { ok: false, code: 'INVALID_EMAIL', error: 'Please enter a valid email address.' };
    }
    if (newPassword.length < PASSWORD_MIN || newPassword.length > 200) {
      return {
        ok: false,
        code: 'WEAK_PASSWORD',
        error: `New password must be at least ${PASSWORD_MIN} characters.`,
      };
    }

    const user = await this.db.getUserByUsername(cleanUsername);
    if (!user || user.email_lower !== cleanEmail) {
      return {
        ok: false,
        code: 'RECOVERY_MISMATCH',
        error: 'Username and registered email do not match any account.',
      };
    }

    const record = await hashPassword(newPassword);
    await this.db.updateUserPassword(user.id, record.salt, record.hash);
    await this.db.deleteUserSessions(user.id);

    return { ok: true, data: { reset: true } };
  }

  async deleteAccount(
    userId: string,
    password: string,
  ): Promise<AuthResult<{ deleted: true; avatarRef: string | null }>> {
    if (!password) {
      return {
        ok: false,
        code: 'INVALID_PASSWORD',
        error: 'Enter your current password to delete your account.',
      };
    }

    const user = await this.db.getUserById(userId);
    if (!user) {
      return { ok: false, code: 'NOT_FOUND', error: 'Account not found.' };
    }

    const valid = await verifyPassword(password, user.password_salt, user.password_hash);
    if (!valid) {
      return { ok: false, code: 'INVALID_PASSWORD', error: 'Incorrect password.' };
    }

    const avatarRef = await this.db.deleteUserAccount(userId);
    return { ok: true, data: { deleted: true, avatarRef } };
  }

  async logout(token: string): Promise<void> {
    const payload = verifyJwt(token, this.jwtSecret);
    if (payload) {
      await this.db.deleteSession(sha256Hex(token));
    }
  }

  async logoutAllSessions(userId: string): Promise<void> {
    await this.db.deleteUserSessions(userId);
  }

  /** Full (DB-backed, revocation-aware) session validation for HTTP endpoints. */
  async resolveUserFromToken(token: string | null | undefined): Promise<PublicUserProfile | null> {
    if (!token) return null;
    const payload = verifyJwt(token, this.jwtSecret);
    if (!payload) return null;

    const session = await this.db.getSession(sha256Hex(token));
    if (!session || session.expires_at <= Date.now()) return null;

    const user = await this.db.getUserById(payload.sub);
    return user ? this.db.toPublicProfile(user) : null;
  }

  /** Fast signature-only validation used to bind socket seats to accounts. */
  resolveUserIdFromTokenSync(token: string | null | undefined): string | null {
    if (!token) return null;
    const payload = verifyJwt(token, this.jwtSecret);
    return payload ? payload.sub : null;
  }

  async getProfileWithHistory(
    userId: string,
  ): Promise<{ profile: PublicUserProfile; history: MatchHistoryRow[] } | null> {
    const user = await this.db.getUserById(userId);
    if (!user) return null;
    return {
      profile: this.db.toPublicProfile(user),
      history: await this.db.getMatchHistory(userId, 20),
    };
  }

  parseSessionCookie(cookieHeader: string | undefined): string | null {
    if (!cookieHeader) return null;
    for (const part of cookieHeader.split(';')) {
      const [name, ...rest] = part.trim().split('=');
      if (name === SESSION_COOKIE) {
        const value = rest.join('=');
        return value || null;
      }
    }
    return null;
  }

  setSessionCookie(res: Response, token: string, secure: boolean): void {
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      maxAge: SESSION_TTL_MS,
      path: '/',
    });
  }

  clearSessionCookie(res: Response): void {
    res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: 'lax', path: '/' });
  }

  private async issueSession(userId: string): Promise<AuthenticatedUser> {
    const user = await this.db.getUserById(userId);
    if (!user) {
      throw new Error('User disappeared while issuing session');
    }

    const sessionId = randomBytes(24).toString('hex');
    const issuedAt = Date.now();
    const expiresAt = issuedAt + SESSION_TTL_MS;
    const token = signJwt(
      { sub: userId, sid: sessionId, iat: Math.floor(issuedAt / 1000), exp: Math.floor(expiresAt / 1000) },
      this.jwtSecret,
    );
    await this.db.createSession(sha256Hex(token), userId, expiresAt);

    return { profile: this.db.toPublicProfile(user), token };
  }

  extractSessionToken(req: Request): string | null {
    return this.parseSessionCookie(req.headers.cookie);
  }
}
