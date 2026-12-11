/**
 * Client-side auth & account API wrapper.
 *
 * All requests ride on httpOnly cookie sessions (SameSite=Lax) — no tokens
 * are ever stored in JavaScript-accessible storage. Guest play needs none
 * of this; these are strictly optional enhancements.
 */

export interface ClientUser {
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

interface ApiResult<T> {
  ok: boolean;
  code?: string;
  error?: string;
  data?: T;
}

async function callApi<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      ...init,
    });
    const body = (await res.json().catch(() => ({}))) as ApiResult<T>;
    if (!res.ok) {
      return { ok: false, code: body.code, error: body.error ?? `Request failed (${res.status}).` };
    }
    return body;
  } catch {
    return { ok: false, error: 'Network error — check your connection and retry.' };
  }
}

export function fetchCurrentUser(): Promise<ApiResult<{ user: ClientUser }>> {
  return callApi('/api/auth/me');
}

export function signup(
  username: string,
  email: string,
  password: string,
): Promise<ApiResult<{ user: ClientUser }>> {
  return callApi('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ username, email, password }),
  });
}

export function login(
  identifier: string,
  password: string,
): Promise<ApiResult<{ user: ClientUser }>> {
  return callApi('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
}

export function resetPassword(
  username: string,
  email: string,
  newPassword: string,
): Promise<ApiResult<{ reset: boolean }>> {
  return callApi('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ username, email, newPassword }),
  });
}

export function logout(): Promise<ApiResult<{ loggedOut: boolean }>> {
  return callApi('/api/auth/logout', { method: 'POST' });
}

export function fetchProfile(): Promise<
  ApiResult<{ profile: ClientUser; history: MatchHistoryRow[] }>
> {
  return callApi('/api/profile');
}

export function deleteAccount(password: string): Promise<ApiResult<{ deleted: boolean }>> {
  return callApi('/api/profile/delete', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export function uploadAvatar(dataUrl: string): Promise<ApiResult<{ avatarUrl: string }>> {
  return callApi('/api/profile/avatar', {
    method: 'POST',
    body: JSON.stringify({ image: dataUrl }),
  });
}

export function fetchLeaderboard(
  sort: 'wins' | 'xp' | 'winrate',
  limit = 50,
): Promise<
  ApiResult<{
    sort: string;
    rows: LeaderboardRow[];
    me: { userId: string; rank: number | null } | null;
    totalPlayers: number;
  }>
> {
  return callApi(`/api/leaderboard?sort=${sort}&limit=${limit}`);
}

/**
 * Loads a picture file, center-crops it to a square, resizes to 256×256 and
 * re-encodes as WebP (JPEG fallback) — keeping uploads tiny (typically
 * 20–150 KB) before they ever reach the server.
 */
export async function compressAvatarFile(file: File): Promise<string> {
  if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) {
    throw new Error('Pick a PNG, JPG, WebP or GIF image.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('That image is too large (over 8 MB).');
  }

  const bitmap = await createImageBitmap(file);
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser could not process the image.');

  // Center-crop to square.
  const side = Math.min(bitmap.width, bitmap.height);
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    size,
    size,
  );
  bitmap.close();

  let dataUrl = canvas.toDataURL('image/webp', 0.85);
  if (dataUrl.length < 32 || !dataUrl.startsWith('data:image/webp')) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  }
  return dataUrl;
}
