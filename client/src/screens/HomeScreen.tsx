import {
  BOT_DIFFICULTIES,
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
  ROOM_CODE_LENGTH,
  type BotDifficulty,
  type GameSpeed,
  type MapId,
  type MatchmakingPreferences,
  type MatchmakingStatusPayload,
  type RoomSessionCredentials,
} from '@capitalloop/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import {
  BrandDiceIcon,
  ChestIcon,
  GlobeIcon,
  InfoIcon,
  LockIcon,
  PaletteIcon,
  RobotIcon,
  SunMoonIcon,
  TrophyIcon,
} from '../assets/icons';
import { AudioControlPopover } from '../components/AudioControlPopover';
import { BoardSelectorCards } from '../components/BoardSelectorCards';
import { HomeBoardShowcase } from '../components/HomeBoardShowcase';
import { SiteFooter } from '../components/SiteFooter';
import type { InfoModalTab } from '../modals/AboutLegalModal';
import { fetchLeaderboard, type LeaderboardRow, type ClientUser } from '../services/authApi';
import { loadNickname } from '../services/sessionStorage';
import type { ThemeMode } from '../types/theme';

type HomeModeTab = 'friends' | 'match' | 'bots';

interface HomeScreenProps {
  initialJoinCode?: string;
  isConnected: boolean;
  isBusy: boolean;
  savedReconnectCreds: RoomSessionCredentials | null;
  matchmakingStatus: MatchmakingStatusPayload | null;
  publicConfig: PublicAppConfig;
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  authUser: ClientUser | null;
  onOpenLogin: () => void;
  onOpenProfile: () => void;
  onOpenLeaderboard: () => void;
  onOpenHowToPlay: () => void;
  onOpenRulesPage: () => void;
  onLogout: () => void;
  onCreateRoom: (
    nickname: string,
    options?: { bots?: Array<{ difficulty: BotDifficulty; nickname?: string }> },
  ) => Promise<boolean>;
  onJoinRoom: (roomCode: string, nickname: string) => Promise<boolean>;
  onStartQuickMatch: (prefs: MatchmakingPreferences) => Promise<boolean>;
  onCancelQuickMatch: () => Promise<void>;
  onReconnect: (creds: RoomSessionCredentials) => Promise<boolean>;
  onOpenTheme: () => void;
  onOpenInfo: (tab?: InfoModalTab) => void;
}

interface PublicAppConfig {
  matchmakingEnabled: boolean;
}

/**
 * Option 2 — 60 / 30 / 10 Color Rule
 * Navy (#14213D) • Cream (#F4EDE3) • Coral (#FF6B5B)
 */
const HOME_THEME_STYLES = `
/* DARK / DEFAULT: 60% Navy | 30% Cream | 10% Coral */
.home-screen.theme-navy-cream-coral {
  --hl-base: #14213d;
  --hl-base-deep: #0e182e;
  --hl-surface: #1b2a4a;
  --hl-surface-elevated: #22345a;
  --hl-surface-soft: rgba(244, 237, 227, 0.06);
  --hl-border: rgba(244, 237, 227, 0.14);
  --hl-border-strong: rgba(244, 237, 227, 0.28);

  --hl-text: #f4ede3;
  --hl-text-secondary: rgba(244, 237, 227, 0.78);
  --hl-text-muted: rgba(244, 237, 227, 0.58);

  --hl-coral: #ff6b5b;
  --hl-coral-hover: #f25746;
  --hl-coral-soft: rgba(255, 107, 91, 0.14);
  --hl-coral-glow: rgba(255, 107, 91, 0.34);

  /* Child components & global token sync */
  --text-primary: var(--hl-text);
  --text-secondary: var(--hl-text-secondary);
  --text-muted: var(--hl-text-muted);
  --bg-primary: var(--hl-base);
  --bg-secondary: var(--hl-base-deep);
  --bg-card: var(--hl-surface);
  --bg-surface: var(--hl-surface);
  --border-color: var(--hl-border);
  --accent-color: var(--hl-coral);
  --primary: var(--hl-coral);

  background:
    radial-gradient(circle at 82% 8%, rgba(255, 107, 91, 0.08), transparent 36%),
    radial-gradient(circle at 12% 24%, rgba(244, 237, 227, 0.05), transparent 42%),
    linear-gradient(180deg, var(--hl-base) 0%, var(--hl-base-deep) 100%);
  color: var(--hl-text);
}

/* LIGHT MODE FLIP: 60% Cream | 30% Navy | 10% Coral */
.home-screen.theme-navy-cream-coral--light {
  --hl-base: #f4ede3;
  --hl-base-deep: #ece3d5;
  --hl-surface: #faf6f0;
  --hl-surface-elevated: #ffffff;
  --hl-surface-soft: rgba(20, 33, 61, 0.05);
  --hl-border: rgba(20, 33, 61, 0.12);
  --hl-border-strong: rgba(20, 33, 61, 0.24);

  --hl-text: #14213d;
  --hl-text-secondary: #374563;
  --hl-text-muted: #5d6a85;

  --hl-coral: #ff6b5b;
  --hl-coral-hover: #eb5545;
  --hl-coral-soft: rgba(255, 107, 91, 0.12);
  --hl-coral-glow: rgba(255, 107, 91, 0.28);

  --text-primary: var(--hl-text);
  --text-secondary: var(--hl-text-secondary);
  --text-muted: var(--hl-text-muted);
  --bg-primary: var(--hl-base);
  --bg-secondary: var(--hl-base-deep);
  --bg-card: var(--hl-surface);
  --bg-surface: var(--hl-surface);
  --border-color: var(--hl-border);
  --accent-color: var(--hl-coral);
  --primary: var(--hl-coral);

  background:
    radial-gradient(circle at 85% 6%, rgba(255, 107, 91, 0.08), transparent 34%),
    linear-gradient(180deg, var(--hl-base) 0%, var(--hl-base-deep) 100%);
  color: var(--hl-text);
}

/* HEADER (30% Secondary Balance) */
.theme-navy-cream-coral .site-header {
  background: color-mix(in srgb, var(--hl-base) 86%, transparent);
  border-bottom: 1px solid var(--hl-border);
  backdrop-filter: blur(12px);
}

.theme-navy-cream-coral .site-header-nav button {
  color: var(--hl-text-secondary);
  transition: color 0.18s ease;
}

.theme-navy-cream-coral .site-header-nav button:hover {
  color: var(--hl-text);
}

.theme-navy-cream-coral .header-account-chip,
.theme-navy-cream-coral .icon-btn {
  background: var(--hl-surface-soft);
  border: 1px solid var(--hl-border);
  color: var(--hl-text);
  transition: background 0.18s ease, border-color 0.18s ease;
}

.theme-navy-cream-coral .header-account-chip:hover,
.theme-navy-cream-coral .icon-btn:hover {
  background: var(--hl-surface-elevated);
  border-color: var(--hl-border-strong);
}

.theme-navy-cream-coral .header-account-level {
  background: var(--hl-coral-soft);
  color: var(--hl-coral);
}

/* HERO SECTION */
.theme-navy-cream-coral .home-hero-eyebrow {
  background: var(--hl-surface-soft);
  border: 1px solid var(--hl-border);
  color: var(--hl-text-secondary);
}

.theme-navy-cream-coral .home-hero-eyebrow svg {
  color: var(--hl-coral);
}

.theme-navy-cream-coral .home-hero-title {
  color: var(--hl-text);
  background: none;
  -webkit-text-fill-color: currentColor;
  letter-spacing: 0.02em;
}

.theme-navy-cream-coral .home-hero-subtitle,
.theme-navy-cream-coral .home-section-subtitle,
.theme-navy-cream-coral .home-mode-note {
  color: var(--hl-text-secondary);
}

.theme-navy-cream-coral .home-hero-guest-note {
  color: var(--hl-text-muted);
}

.theme-navy-cream-coral .home-hero-guest-note strong,
.theme-navy-cream-coral .home-section-title {
  color: var(--hl-text);
}

.theme-navy-cream-coral .home-connecting-badge {
  background: var(--hl-coral-soft);
  color: var(--hl-coral);
  border: 1px solid rgba(255, 107, 91, 0.35);
  margin-top: 4px;
}

/* 10% ACCENT: ONLY PRIMARY CTA BUTTONS */
.theme-navy-cream-coral .btn-play-online,
.theme-navy-cream-coral .btn-primary {
  background: linear-gradient(180deg, var(--hl-coral) 0%, #f25746 100%);
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 8px 22px var(--hl-coral-glow);
  transition: transform 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
}

.theme-navy-cream-coral .btn-play-online:hover:not(:disabled),
.theme-navy-cream-coral .btn-primary:hover:not(:disabled) {
  background: var(--hl-coral-hover);
  transform: translateY(-1px);
  box-shadow: 0 12px 28px var(--hl-coral-glow);
}

.theme-navy-cream-coral .btn-play-online:disabled,
.theme-navy-cream-coral .btn-primary:disabled {
  opacity: 0.5;
  box-shadow: none;
  transform: none;
  cursor: not-allowed;
}

/* SECONDARY & GHOST BUTTONS (30% Neutral Balance) */
.theme-navy-cream-coral .home-hero-cta-secondary,
.theme-navy-cream-coral .btn-secondary {
  background: var(--hl-surface-soft);
  color: var(--hl-text);
  border: 1px solid var(--hl-border-strong);
  box-shadow: none;
  transition: background 0.16s ease, border-color 0.16s ease;
}

.theme-navy-cream-coral .home-hero-cta-secondary:hover:not(:disabled),
.theme-navy-cream-coral .btn-secondary:hover:not(:disabled) {
  background: var(--hl-surface-elevated);
  border-color: var(--hl-text);
}

.theme-navy-cream-coral .btn-ghost {
  color: var(--hl-text-secondary);
  border: 1px solid transparent;
}

.theme-navy-cream-coral .btn-ghost:hover {
  color: var(--hl-text);
  background: var(--hl-surface-soft);
  border-color: var(--hl-border);
}

/* CARDS, LEADERBOARD & PANELS */
.theme-navy-cream-coral .panel-card.home-card,
.theme-navy-cream-coral .home-leaderboard-preview,
.theme-navy-cream-coral .home-feature-card,
.theme-navy-cream-coral .home-howto-link,
.theme-navy-cream-coral .matchmaking-status-card {
  background: var(--hl-surface);
  border: 1px solid var(--hl-border);
  color: var(--hl-text);
  box-shadow: 0 10px 30px rgba(8, 14, 28, 0.18);
}

.theme-navy-cream-coral--light .panel-card.home-card,
.theme-navy-cream-coral--light .home-leaderboard-preview,
.theme-navy-cream-coral--light .home-feature-card,
.theme-navy-cream-coral--light .home-howto-link,
.theme-navy-cream-coral--light .matchmaking-status-card {
  box-shadow: 0 8px 24px rgba(20, 33, 61, 0.06);
}

.theme-navy-cream-coral .home-howto-link:hover,
.theme-navy-cream-coral .home-feature-card:hover {
  border-color: var(--hl-border-strong);
}

.theme-navy-cream-coral .home-feature-card h4,
.theme-navy-cream-coral .howto-link-title {
  color: var(--hl-text);
}

.theme-navy-cream-coral .home-feature-card p,
.theme-navy-cream-coral .howto-link-sub {
  color: var(--hl-text-secondary);
}

/* LEADERBOARD PREVIEW */
.theme-navy-cream-coral .home-lb-head {
  color: var(--hl-text);
  border-bottom: 1px solid var(--hl-border);
}

.theme-navy-cream-coral .home-lb-more {
  color: var(--hl-coral);
}

.theme-navy-cream-coral .home-lb-row {
  border-bottom: 1px solid var(--hl-border);
}

.theme-navy-cream-coral .home-lb-row.rank-1 .home-lb-rank {
  color: var(--hl-coral);
}

.theme-navy-cream-coral .home-lb-wins {
  color: var(--hl-text-muted);
}

/* MODE TABS & FORM FIELDS */
.theme-navy-cream-coral .home-mode-tabs {
  background: var(--hl-base-deep);
  border: 1px solid var(--hl-border);
}

.theme-navy-cream-coral .home-mode-tab {
  color: var(--hl-text-secondary);
  background: transparent;
  transition: background 0.16s ease, color 0.16s ease;
}

.theme-navy-cream-coral .home-mode-tab:hover {
  color: var(--hl-text);
}

.theme-navy-cream-coral .home-mode-tab.active {
  background: var(--hl-surface-elevated);
  color: var(--hl-text);
  border: 1px solid var(--hl-border-strong);
  box-shadow: inset 0 -2px 0 var(--hl-coral);
}

.theme-navy-cream-coral .setting-label {
  color: var(--hl-text-secondary);
}

.theme-navy-cream-coral .input-field,
.theme-navy-cream-coral .select-field {
  background: var(--hl-base-deep);
  color: var(--hl-text);
  border: 1px solid var(--hl-border);
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.theme-navy-cream-coral .input-field::placeholder {
  color: var(--hl-text-muted);
}

.theme-navy-cream-coral .input-field:focus,
.theme-navy-cream-coral .select-field:focus {
  outline: none;
  border-color: var(--hl-coral);
  box-shadow: 0 0 0 3px rgba(255, 107, 91, 0.22);
}

.theme-navy-cream-coral .select-field option {
  background-color: var(--hl-surface);
  color: var(--hl-text);
}

.theme-navy-cream-coral .home-divider {
  color: var(--hl-text-muted);
}

.theme-navy-cream-coral .home-private-banner {
  background: var(--hl-surface-soft);
  border: 1px solid var(--hl-border);
  color: var(--hl-text-secondary);
}

.theme-navy-cream-coral .matchmaking-spinner {
  border-color: var(--hl-border);
  border-top-color: var(--hl-coral);
}

/* FLOATING BACKGROUND ICONS */
.theme-navy-cream-coral .home-floating-icons {
  opacity: 0.08;
}

.theme-navy-cream-coral .home-float-accent {
  color: var(--hl-coral);
}

.theme-navy-cream-coral .home-float-secondary {
  color: var(--hl-text);
}
`;

/** Lazy leaderboard preview shown in the hero (fetches once, fails silently). */
function LeaderboardPreview({ onOpen }: { onOpen: () => void }) {
  const [rows, setRows] = useState<LeaderboardRow[]>([]);

  useEffect(() => {
    let active = true;
    void fetchLeaderboard('wins', 3).then((res) => {
      if (active && res.ok && res.data && res.data.rows.length > 0) {
        setRows(res.data.rows);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (rows.length === 0) return null;

  return (
    <aside className="home-leaderboard-preview" aria-label="Leaderboard preview">
      <div className="home-lb-head">
        <TrophyIcon size={15} />
        <span>Top Players</span>
        <button type="button" className="home-lb-more" onClick={onOpen}>
          View all →
        </button>
      </div>
      <ol className="home-lb-list">
        {rows.map((row) => (
          <li key={row.userId} className={`home-lb-row rank-${row.rank}`}>
            <span className="home-lb-rank">#{row.rank}</span>
            {row.avatarUrl ? (
              <img src={row.avatarUrl} alt="" width={22} height={22} className="home-lb-avatar" />
            ) : null}
            <span className="home-lb-name">{row.username}</span>
            <span className="home-lb-wins">{row.wins} wins</span>
          </li>
        ))}
      </ol>
    </aside>
  );
}

export function HomeScreen({
  initialJoinCode = '',
  isConnected,
  isBusy,
  savedReconnectCreds,
  matchmakingStatus,
  publicConfig,
  themeMode,
  onToggleTheme,
  authUser,
  onOpenLogin,
  onOpenProfile,
  onOpenLeaderboard,
  onOpenHowToPlay,
  onOpenRulesPage,
  onLogout,
  onCreateRoom,
  onJoinRoom,
  onStartQuickMatch,
  onCancelQuickMatch,
  onReconnect,
  onOpenTheme,
  onOpenInfo,
}: HomeScreenProps) {
  const [mode, setMode] = useState<HomeModeTab>('match');
  const [nickname, setNickname] = useState<string>(() => authUser?.username ?? loadNickname());
  const [roomCode, setRoomCode] = useState<string>(initialJoinCode.toUpperCase());

  const [matchMapId, setMatchMapId] = useState<MapId>('classic-metro');
  const [matchSpeed, setMatchSpeed] = useState<GameSpeed>('NORMAL');
  const [matchTargetPlayers, setMatchTargetPlayers] = useState<number>(2);

  const [botCount, setBotCount] = useState<number>(1);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('MEDIUM');

  const validNickname =
    nickname.trim().length >= NICKNAME_MIN_LENGTH && nickname.trim().length <= NICKNAME_MAX_LENGTH;
  const validCode = roomCode.trim().length === ROOM_CODE_LENGTH;
  const isSearching = matchmakingStatus?.status === 'SEARCHING';

  const handleCreatePrivate = async () => {
    if (!validNickname || isBusy) return;
    await onCreateRoom(nickname.trim());
  };

  const handleCreateWithBots = async () => {
    if (!validNickname || isBusy) return;
    const bots = Array.from({ length: botCount }).map(() => ({ difficulty: botDifficulty }));
    await onCreateRoom(nickname.trim(), { bots });
  };

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validNickname || !validCode || isBusy) return;
    await onJoinRoom(roomCode.trim().toUpperCase(), nickname.trim());
  };

  const handleStartMatch = async () => {
    if (!validNickname || isBusy || isSearching) return;
    await onStartQuickMatch({
      nickname: nickname.trim(),
      mapId: matchMapId,
      gameSpeed: matchSpeed,
      targetPlayers: matchTargetPlayers,
    });
  };

  const handleSelectBoardFromShowcase = (mapId: MapId) => {
    setMatchMapId(mapId);
    setMode('match');
    requestAnimationFrame(() => {
      const el = document.querySelector('.home-mode-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  };

  return (
    <div className={`home-screen theme-navy-cream-coral theme-navy-cream-coral--${themeMode}`}>
      <style>{HOME_THEME_STYLES}</style>

      {/* CRISP STUDIO HEADER */}
      <header className="site-header" role="banner">
        <button
          type="button"
          className="site-header-logo"
          aria-label="CapitalLoop — home"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <CapitalLoopLogo variant="compact" size={32} />
        </button>

        <nav className="site-header-nav" aria-label="Primary">
          <button type="button" onClick={onOpenLeaderboard}>Leaderboard</button>
          <button type="button" onClick={onOpenHowToPlay}>How to Play</button>
          <button type="button" onClick={onOpenRulesPage}>Rules</button>
        </nav>

        <div className="site-header-actions">
          {authUser ? (
            <div className="header-account">
              <button
                type="button"
                className="header-account-chip"
                onClick={onOpenProfile}
                title="Open your profile"
                aria-label={`Open profile — ${authUser.username}, level ${authUser.level}`}
              >
                {authUser.avatarUrl ? (
                  <img
                    src={authUser.avatarUrl}
                    alt=""
                    className="header-avatar-img"
                    width={26}
                    height={26}
                  />
                ) : (
                  <span className="header-avatar-initials" aria-hidden="true">
                    {authUser.username.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <span className="header-account-name">{authUser.username}</span>
                <span className="header-account-level">Lv {authUser.level}</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                title="Log out"
                aria-label="Log out"
                onClick={onLogout}
              >
                <span aria-hidden="true" style={{ fontSize: 13, fontWeight: 800 }}>⏻</span>
              </button>
            </div>
          ) : (
            <div className="header-auth-buttons">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ whiteSpace: 'nowrap' }}
                onClick={onOpenLogin}
              >
                Sign in
              </button>
            </div>
          )}
          <button
            type="button"
            className="icon-btn"
            title="About, Rules & Legal"
            onClick={() => onOpenInfo('about')}
            aria-label="About and Rules"
          >
            <InfoIcon size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title={themeMode === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            onClick={onToggleTheme}
            aria-label="Toggle Light or Dark Theme"
          >
            <SunMoonIcon isLight={themeMode === 'light'} size={16} />
          </button>
          <AudioControlPopover />
        </div>
      </header>

      {/* HERO SECTION */}
      <div className="home-hero-premium">
        <div className="home-hero-main">
          <span className="home-hero-eyebrow">
            <BrandDiceIcon size={14} /> Modern Multiplayer Board Strategy
          </span>
          <h1 className="home-hero-title">CAPITALLOOP</h1>
          <p className="home-hero-subtitle">
            Own the board. Outsmart the world. Three playable boards, fair cryptographic dice,
            private rooms, Play Online matchmaking and smart AI bots — with your favorite emoji
            as the game token.
          </p>

          <div className="home-hero-cta-row">
            <button
              type="button"
              className="btn-play-online"
              disabled={!validNickname || isBusy || !isConnected || !publicConfig.matchmakingEnabled}
              onClick={() => {
                if (!validNickname) {
                  const input = document.getElementById('home-nickname');
                  if (input) {
                    input.focus();
                    input.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }
                  return;
                }
                setMode('match');
                void handleStartMatch();
              }}
              aria-label="Play Online — start matchmaking"
            >
              <GlobeIcon size={18} /> Play Online
            </button>
            <button
              type="button"
              className="home-hero-cta-secondary"
              onClick={() => {
                setMode('friends');
                const el = document.querySelector('.home-mode-section');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            >
              <LockIcon size={15} /> Play with Friends
            </button>
          </div>

          <div className="home-hero-guest-note">
            <strong>Play instantly as a guest</strong> &nbsp;•&nbsp; Optional free account for
            levels, stats &amp; leaderboard &nbsp;•&nbsp; No installs &nbsp;•&nbsp; Mobile,
            tablet &amp; desktop
          </div>

          {!isConnected && (
            <span className="badge-pill home-connecting-badge">
              Connecting to server...
            </span>
          )}
        </div>

        <LeaderboardPreview onOpen={onOpenLeaderboard} />
      </div>

      {/* THREE BOARD PREVIEW SHOWCASE */}
      <section aria-label="Three playable boards">
        <h2 className="home-section-title">Three Premium Boards</h2>
        <p className="home-section-subtitle">
          Pick a board to start playing online — each one runs on the same authoritative engine
          with fair cryptographic dice and full multiplayer sync.
        </p>
        <HomeBoardShowcase activeMapId={matchMapId} onSelectBoard={handleSelectBoardFromShowcase} />
      </section>

      {/* MODE SELECTOR SECTION */}
      <section className="home-mode-section" aria-label="Choose your play mode">
        <h2 className="home-section-title">Choose Your Mode</h2>
        <p className="home-section-subtitle">
          Play Online with other players, create a private room with friends, or challenge smart
          AI bots. Enter your nickname to begin.
        </p>

        <div className="panel-card home-card">
          {savedReconnectCreds && (
            <button
              type="button"
              className="btn btn-success"
              disabled={isBusy || !isConnected}
              onClick={() => void onReconnect(savedReconnectCreds)}
            >
              Reconnect to Room {savedReconnectCreds.roomCode}
            </button>
          )}

          {/* Shared Nickname Field */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label className="setting-label" htmlFor="home-nickname">
              Your Nickname
            </label>
            <input
              id="home-nickname"
              type="text"
              className="input-field"
              placeholder="Enter nickname (2–18 chars)"
              maxLength={NICKNAME_MAX_LENGTH}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
              {authUser
                ? `Signed in as ${authUser.username} — your stats & XP are tracked.`
                : 'Guest player — no account needed. Create one anytime for stats & XP.'}
            </span>
          </div>

          {/* 3-Mode Selector */}
          <div className="home-mode-tabs" role="tablist" aria-label="Play modes">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'friends'}
              className={`home-mode-tab ${mode === 'friends' ? 'active' : ''}`}
              onClick={() => setMode('friends')}
            >
              <LockIcon size={14} />
              <span>Friends</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'match'}
              className={`home-mode-tab ${mode === 'match' ? 'active' : ''}`}
              onClick={() => setMode('match')}
            >
              <GlobeIcon size={14} />
              <span>Play Online</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'bots'}
              className={`home-mode-tab ${mode === 'bots' ? 'active' : ''}`}
              onClick={() => setMode('bots')}
            >
              <RobotIcon size={14} />
              <span>vs Bots</span>
            </button>
          </div>

          {/* MODE A: PLAY WITH FRIENDS */}
          {mode === 'friends' && (
            <div className="home-mode-panel">
              <button
                type="button"
                className="btn btn-primary btn-lg"
                style={{ width: '100%' }}
                disabled={!validNickname || isBusy || !isConnected}
                onClick={() => void handleCreatePrivate()}
              >
                <LockIcon size={17} />
                Create Private Room
              </button>

              <div className="home-divider">or join with invite code</div>

              <form className="join-row" onSubmit={(e) => void handleJoinSubmit(e)}>
                <input
                  type="text"
                  className="input-field code-input"
                  placeholder="5-CHAR"
                  maxLength={ROOM_CODE_LENGTH}
                  value={roomCode}
                  onChange={(e) =>
                    setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                  }
                  aria-label="5-character private room code"
                />
                <button
                  type="submit"
                  className="btn btn-secondary"
                  style={{ whiteSpace: 'nowrap' }}
                  disabled={!validNickname || !validCode || isBusy || !isConnected}
                >
                  Join
                </button>
              </form>
            </div>
          )}

          {/* MODE B: PLAY ONLINE */}
          {mode === 'match' && (
            <div className="home-mode-panel">
              {!publicConfig.matchmakingEnabled ? (
                <div className="home-private-banner">
                  Public Play Online is currently disabled on this server.
                </div>
              ) : isSearching && matchmakingStatus ? (
                <div className="matchmaking-status-card">
                  <div className="matchmaking-spinner" aria-hidden="true" />
                  <div style={{ fontWeight: 800, fontSize: '0.94rem' }}>
                    Searching for players...
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    Found {matchmakingStatus.queueSize} / {matchmakingStatus.targetPlayers} players •{' '}
                    {matchmakingStatus.gameSpeed === 'FAST' ? 'Fast' : 'Normal'} speed
                  </div>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => void onCancelQuickMatch()}
                  >
                    Cancel Search
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <div className="setting-label" style={{ marginBottom: 6 }}>
                      Choose Board
                    </div>
                    <BoardSelectorCards
                      selectedMapId={matchMapId}
                      compact
                      onSelect={setMatchMapId}
                    />
                  </div>

                  <div className="home-compact-grid two-col">
                    <div>
                      <label className="setting-label" htmlFor="mm-players">
                        Players
                      </label>
                      <select
                        id="mm-players"
                        className="select-field"
                        value={matchTargetPlayers}
                        onChange={(e) => setMatchTargetPlayers(Number(e.target.value))}
                      >
                        <option value={2}>2 Players</option>
                        <option value={3}>3 Players</option>
                        <option value={4}>4 Players</option>
                      </select>
                    </div>
                    <div>
                      <label className="setting-label" htmlFor="mm-speed">
                        Speed
                      </label>
                      <select
                        id="mm-speed"
                        className="select-field"
                        value={matchSpeed}
                        onChange={(e) => setMatchSpeed(e.target.value as GameSpeed)}
                      >
                        <option value="NORMAL">Normal</option>
                        <option value="FAST">Fast</option>
                      </select>
                    </div>
                  </div>

                  <p className="home-mode-note">
                    Once matched, a settings confirmation popup lets you review and customize
                    rules before the game begins. Guest players welcome.
                  </p>

                  <button
                    type="button"
                    className="btn-play-online"
                    style={{ width: '100%', fontSize: '1rem', padding: '14px 22px' }}
                    disabled={!validNickname || isBusy || !isConnected}
                    onClick={() => void handleStartMatch()}
                  >
                    <GlobeIcon size={17} />
                    Find Play Online Match
                  </button>
                </>
              )}
            </div>
          )}

          {/* MODE C: PLAY WITH BOTS */}
          {mode === 'bots' && (
            <div className="home-mode-panel">
              <div className="home-compact-grid two-col">
                <div>
                  <label className="setting-label" htmlFor="bot-count">
                    AI Opponents
                  </label>
                  <select
                    id="bot-count"
                    className="select-field"
                    value={botCount}
                    onChange={(e) => setBotCount(Number(e.target.value))}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} AI Bot{n > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="setting-label" htmlFor="bot-diff">
                    Difficulty
                  </label>
                  <select
                    id="bot-diff"
                    className="select-field"
                    value={botDifficulty}
                    onChange={(e) => setBotDifficulty(e.target.value as BotDifficulty)}
                  >
                    {BOT_DIFFICULTIES.map((diff) => (
                      <option key={diff} value={diff}>
                        {diff.charAt(0) + diff.slice(1).toLowerCase()}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="home-mode-note">
                Fair AI bots follow identical rules and random dice. Pick any of the 3 boards and
                customize settings in the lobby before starting.
              </p>

              <button
                type="button"
                className="btn btn-primary btn-lg"
                style={{ width: '100%' }}
                disabled={!validNickname || isBusy || !isConnected}
                onClick={() => void handleCreateWithBots()}
              >
                <RobotIcon size={17} />
                Create Bot Match
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="home-features" aria-label="Features">
        <div className="home-feature-card">
          <h4>Server-Authoritative Fair Play</h4>
          <p>
            Every roll and trade is validated by the server with cryptographic randomness —
            nobody can cheat the dice.
          </p>
        </div>
        <div className="home-feature-card">
          <h4>Made for Mobile First</h4>
          <p>
            Portrait-friendly rooms, tap-sized controls and a board that stays readable on any
            phone, tablet or 4K desktop.
          </p>
        </div>
        <div className="home-feature-card">
          <h4>Deep Strategy Economy</h4>
          <p>
            Live auctions, player trades, mortgages, houses &amp; hotels, and 20+ tunable house
            rules across three distinct boards.
          </p>
        </div>
      </section>

      {/* How-to-play quick links */}
      <section className="home-howto-links" aria-label="Learn to play">
        <button type="button" className="home-howto-link" onClick={onOpenHowToPlay}>
          <span className="howto-link-title">New to CapitalLoop?</span>
          <span className="howto-link-sub">Read the 5-minute How to Play guide →</span>
        </button>
        <button type="button" className="home-howto-link" onClick={onOpenRulesPage}>
          <span className="howto-link-title">Complete rulebook</span>
          <span className="howto-link-sub">Every engine rule, precisely documented →</span>
        </button>
      </section>

      {/* Theme Customizer Trigger */}
      <div style={{ width: '100%', maxWidth: 540, margin: '20px auto 0', display: 'flex', justifyContent: 'center' }}>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onOpenTheme}
          aria-label="Open theme customizer"
        >
          <PaletteIcon size={14} /> Customize Theme Colors
        </button>
      </div>

      {/* STUDIO FOOTER */}
      <SiteFooter onOpenRules={() => onOpenInfo('rules')} />

      <div className="home-floating-icons" aria-hidden="true">
        <ChestIcon size={44} />
        <span className="home-float-accent" style={{ fontSize: '2.6rem', fontWeight: 900 }}>?</span>
        <BrandDiceIcon size={44} />
        <span className="home-float-secondary" style={{ fontSize: '2.4rem', fontWeight: 900 }}>$</span>
      </div>
    </div>
  );
}
