import type { RoomSessionCredentials } from '@capitalloop/shared';
import type { ThemeConfig } from '../types/theme';

const SESSION_PREFIX = 'capitalloop:session:';
const LAST_ROOM_KEY = 'capitalloop:lastRoom';
const NICKNAME_KEY = 'capitalloop:nickname';
const THEME_KEY = 'capitalloop:theme';
const MUTE_KEY = 'capitalloop:muted';
const VOLUME_KEY = 'capitalloop:volume';
const SFX_VOLUME_KEY = 'capitalloop:sfxVolume';
const MUSIC_VOLUME_KEY = 'capitalloop:musicVolume';
const MUSIC_ENABLED_KEY = 'capitalloop:musicEnabled';

export function saveRoomCredentials(creds: RoomSessionCredentials): void {
  try {
    const code = creds.roomCode.toUpperCase();
    localStorage.setItem(`${SESSION_PREFIX}${code}`, JSON.stringify(creds));
    localStorage.setItem(LAST_ROOM_KEY, code);
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export function loadRoomCredentials(roomCode: string): RoomSessionCredentials | null {
  try {
    const raw = localStorage.getItem(`${SESSION_PREFIX}${roomCode.toUpperCase()}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RoomSessionCredentials;
    if (parsed && parsed.roomCode && parsed.playerId && parsed.sessionToken) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearRoomCredentials(roomCode: string): void {
  try {
    const code = roomCode.toUpperCase();
    localStorage.removeItem(`${SESSION_PREFIX}${code}`);
    if (localStorage.getItem(LAST_ROOM_KEY) === code) {
      localStorage.removeItem(LAST_ROOM_KEY);
    }
  } catch {
    // Ignore
  }
}

export function loadLastRoomCredentials(): RoomSessionCredentials | null {
  try {
    const lastCode = localStorage.getItem(LAST_ROOM_KEY);
    if (!lastCode) return null;
    return loadRoomCredentials(lastCode);
  } catch {
    return null;
  }
}

export function saveNickname(nickname: string): void {
  try {
    localStorage.setItem(NICKNAME_KEY, nickname);
  } catch {
    // Ignore
  }
}

export function loadNickname(): string {
  try {
    return localStorage.getItem(NICKNAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveThemeConfig(theme: ThemeConfig): void {
  try {
    localStorage.setItem(THEME_KEY, JSON.stringify(theme));
  } catch {
    // Ignore
  }
}

export function loadThemeConfig(): ThemeConfig | null {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ThemeConfig;
  } catch {
    return null;
  }
}

export function saveSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore
  }
}

export function loadSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveSoundVolume(volume: number): void {
  try {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.75));
    localStorage.setItem(VOLUME_KEY, clamped.toFixed(2));
  } catch {
    // Ignore
  }
}

export function loadSoundVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    if (!raw) return 0.75;
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed)) return 0.75;
    return Math.max(0, Math.min(1, parsed));
  } catch {
    return 0.75;
  }
}

export function saveSfxVolume(volume: number): void {
  try {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.8));
    localStorage.setItem(SFX_VOLUME_KEY, clamped.toFixed(2));
  } catch {
    // Ignore
  }
}

export function loadSfxVolume(): number {
  try {
    const raw = localStorage.getItem(SFX_VOLUME_KEY);
    if (!raw) return loadSoundVolume();
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed)) return 0.8;
    return Math.max(0, Math.min(1, parsed));
  } catch {
    return 0.8;
  }
}

export function saveMusicVolume(volume: number): void {
  try {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.35));
    localStorage.setItem(MUSIC_VOLUME_KEY, clamped.toFixed(2));
  } catch {
    // Ignore
  }
}

export function loadMusicVolume(): number {
  try {
    const raw = localStorage.getItem(MUSIC_VOLUME_KEY);
    if (!raw) return 0.35;
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed)) return 0.35;
    return Math.max(0, Math.min(1, parsed));
  } catch {
    return 0.35;
  }
}

export function saveMusicEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(MUSIC_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore
  }
}

export function loadMusicEnabled(): boolean {
  try {
    const raw = localStorage.getItem(MUSIC_ENABLED_KEY);
    // Default off until user toggles on or adjusts music slider, keeping first-load calm
    return raw === '1';
  } catch {
    return false;
  }
}

// ---- Player identity preferences (emoji token + color) -------------------------

const TOKEN_EMOJI_KEY = 'capitalloop:tokenEmoji';
const TOKEN_COLOR_KEY = 'capitalloop:tokenColor';

export function saveTokenEmoji(emoji: string): void {
  try {
    localStorage.setItem(TOKEN_EMOJI_KEY, emoji);
  } catch {
    // Ignore
  }
}

export function loadTokenEmoji(): string | null {
  try {
    return localStorage.getItem(TOKEN_EMOJI_KEY);
  } catch {
    return null;
  }
}

export function saveTokenColor(color: string): void {
  try {
    localStorage.setItem(TOKEN_COLOR_KEY, color);
  } catch {
    // Ignore
  }
}

export function loadTokenColor(): string | null {
  try {
    return localStorage.getItem(TOKEN_COLOR_KEY);
  } catch {
    return null;
  }
}
