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

/* ==========================================================================
   THEME-MATCHED MINIMAL 1.6px STROKE ICONS (NAVY • CREAM • CORAL)
   ========================================================================== */

function IconArrowRight({ size = 16 }: { size?: number }) {
  return (
    <svg className="tw-arrow" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

function IconTrophy({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  );
}

function IconBook({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
    </svg>
  );
}

function IconScroll({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8" />
      <path d="M8 17h5" />
    </svg>
  );
}

function IconGlobe({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3.6 9h16.8" />
      <path d="M3.6 15h16.8" />
      <path d="M12 3a13.5 13.5 0 0 0 0 18" />
      <path d="M12 3a13.5 13.5 0 0 1 0 18" />
    </svg>
  );
}

function IconLock({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="16" height="10" x="4" y="11" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function IconBot({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="16" height="12" x="4" y="8" rx="3" />
      <path d="M12 8V4" />
      <circle cx="12" cy="3" r="1" />
      <path d="M9 14h.01" />
      <path d="M15 14h.01" />
    </svg>
  );
}

function IconShield({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3 5 6v6c0 4.6 3 7.9 7 9 4-1.1 7-4.4 7-9V6l-7-3Z" />
      <path d="m9.5 12 1.7 1.7 3.8-3.8" />
    </svg>
  );
}

function IconDevices({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="14" height="10" x="2" y="4" rx="2" />
      <path d="M2 17h10" />
      <rect width="6" height="11" x="16" y="9" rx="1.5" />
    </svg>
  );
}

function IconLayers({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z" />
      <path d="m3 12 9 4.5 9-4.5" />
      <path d="m3 16.5 9 4.5 9-4.5" />
    </svg>
  );
}

function IconSpark({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v3" />
      <path d="M12 18v3" />
      <path d="M3 12h3" />
      <path d="M18 12h3" />
      <path d="m6.5 6.5 2 2" />
      <path d="m15.5 15.5 2 2" />
      <path d="m17.5 6.5-2 2" />
      <path d="m8.5 15.5-2 2" />
    </svg>
  );
}

function IconSunMoon({ isLight, size = 15 }: { isLight: boolean; size?: number }) {
  return isLight ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

function IconInfo({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}

function IconPalette({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
      <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
      <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
      <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.6 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.6 1.6-1.6H16c3.3 0 6-2.7 6-6 0-4.9-4.5-8.6-10-8.6Z" />
    </svg>
  );
}

function IconLogout({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" x2="9" y1="12" y2="12" />
    </svg>
  );
}

/* ==========================================================================
   TOP-RIGHT FROSTED GLASS CARD (LEADERBOARD OR LIVE ARENA OVERVIEW)
   ========================================================================== */

function HeroGlassCard({
  onOpenLeaderboard,
  isConnected,
}: {
  onOpenLeaderboard: () => void;
  isConnected: boolean;
}) {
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

  return (
    <aside className="tw-glass-card" aria-label={rows.length > 0 ? 'Top Players' : 'Live Arena Status'}>
      <div className="tw-glass-card-head">
        <span className="tw-eyebrow-micro">
          <IconTrophy size={13} />
          {rows.length > 0 ? 'Top Strategists' : 'Live Arena'}
        </span>
        <button type="button" className="tw-link-subtle" onClick={onOpenLeaderboard}>
          Leaderboard →
        </button>
      </div>

      {rows.length > 0 ? (
        <ol className="tw-lb-list">
          {rows.map((row) => (
            <li key={row.userId} className="tw-lb-item">
              <div className="tw-lb-left">
                <span className="tw-lb-rank">0{row.rank}</span>
                {row.avatarUrl ? (
                  <img src={row.avatarUrl} alt="" width={24} height={24} className="tw-avatar" />
                ) : (
                  <span className="tw-avatar" aria-hidden="true">
                    {row.username.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="tw-lb-name">{row.username}</span>
              </div>
              <span className="tw-lb-meta">{row.wins} wins</span>
            </li>
          ))}
        </ol>
      ) : (
        <div className="tw-lb-list">
          <div className="tw-lb-item">
            <span className="tw-lb-name">Server Engine</span>
            <span className="tw-lb-meta">{isConnected ? 'Online · Fair RNG' : 'Connecting...'}</span>
          </div>
          <div className="tw-lb-item">
            <span className="tw-lb-name">Playable Boards</span>
            <span className="tw-lb-meta">3 Global Maps</span>
          </div>
          <div className="tw-lb-item">
            <span className="tw-lb-name">Entry</span>
            <span className="tw-lb-meta">Instant Guest · Free</span>
          </div>
        </div>
      )}
    </aside>
  );
}

/* ==========================================================================
   MAIN HOMESCREEN COMPONENT
   ========================================================================== */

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

  const scrollToPlaySection = (targetMode?: HomeModeTab, focusInput = false) => {
    if (targetMode) setMode(targetMode);
    requestAnimationFrame(() => {
      const section = document.getElementById('play-studio');
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      if (focusInput) {
        const input = document.getElementById('home-nickname');
        if (input) input.focus({ preventScroll: true });
      }
    });
  };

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
    if (!validNickname) {
      scrollToPlaySection('match', true);
      return;
    }
    if (isBusy || isSearching) return;
    await onStartQuickMatch({
      nickname: nickname.trim(),
      mapId: matchMapId,
      gameSpeed: matchSpeed,
      targetPlayers: matchTargetPlayers,
    });
  };

  const handleSelectBoardFromShowcase = (mapId: MapId) => {
    setMatchMapId(mapId);
    scrollToPlaySection('match');
  };

  return (
    <div className={`home-screen tw-home tw-mode-${themeMode}`}>
      {/* HERO CANVAS — FLUTED GLASS NAVY + AMBIENT CORAL/CREAM LIGHT */}
      <section className="tw-hero-shell" aria-label="Welcome to CapitalLoop">
        <div className="tw-hero-glow" aria-hidden="true" />
        <div className="tw-hero-fluted" aria-hidden="true" />
        <div className="tw-hero-vignette" aria-hidden="true" />

        {/* FLOATING EDITORIAL HEADER */}
        <header className="tw-header" role="banner">
          <button
            type="button"
            className="tw-brand-btn"
            aria-label="CapitalLoop — home"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <CapitalLoopLogo variant="compact" size={28} />
          </button>

          <nav className="tw-nav-pill" aria-label="Primary navigation">
            <button
              type="button"
              className="tw-nav-item tw-nav-item--active"
              onClick={() => scrollToPlaySection('match')}
            >
              <IconGlobe size={14} />
              <span>Play</span>
            </button>
            <button type="button" className="tw-nav-item" onClick={onOpenLeaderboard}>
              <IconTrophy size={14} />
              <span>Leaderboard</span>
            </button>
            <button type="button" className="tw-nav-item" onClick={onOpenHowToPlay}>
              <IconBook size={14} />
              <span>Guide</span>
            </button>
            <button type="button" className="tw-nav-item" onClick={onOpenRulesPage}>
              <IconScroll size={14} />
              <span>Rules</span>
            </button>
          </nav>

          <div className="tw-header-actions">
            {authUser ? (
              <>
                <button
                  type="button"
                  className="tw-account-pill"
                  onClick={onOpenProfile}
                  title="Open your profile"
                  aria-label={`Open profile — ${authUser.username}, level ${authUser.level}`}
                >
                  {authUser.avatarUrl ? (
                    <img src={authUser.avatarUrl} alt="" width={26} height={26} className="tw-avatar" />
                  ) : (
                    <span className="tw-avatar" aria-hidden="true">
                      {authUser.username.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <span>{authUser.username}</span>
                  <span className="tw-lvl-tag">Lv {authUser.level}</span>
                </button>
                <button
                  type="button"
                  className="tw-icon-circle"
                  title="Log out"
                  aria-label="Log out"
                  onClick={onLogout}
                >
                  <IconLogout />
                </button>
              </>
            ) : (
              <button
                type="button"
                className="tw-btn-ghost-pill"
                style={{ padding: '8px 16px', fontSize: '0.82rem', whiteSpace: 'nowrap' }}
                onClick={onOpenLogin}
              >
                Sign in
              </button>
            )}

            <button
              type="button"
              className="tw-icon-circle"
              title="About, Rules & Legal"
              aria-label="About and Rules"
              onClick={() => onOpenInfo('about')}
            >
              <IconInfo />
            </button>
            <button
              type="button"
              className="tw-icon-circle"
              title={themeMode === 'dark' ? 'Switch to Cream Light Theme' : 'Switch to Navy Dark Theme'}
              aria-label="Toggle theme"
              onClick={onToggleTheme}
            >
              <IconSunMoon isLight={themeMode === 'light'} />
            </button>
            <AudioControlPopover />
          </div>
        </header>

        {/* HERO STAGE */}
        <div className="tw-hero-stage">
          <div className="tw-hero-top-row">
            <span className="tw-status-chip">
              <span className="tw-live-dot" aria-hidden="true" />
              {isConnected
                ? 'Multiplayer Board Strategy · Play instantly as a guest'
                : 'Connecting to live game server...'}
            </span>

            <HeroGlassCard onOpenLeaderboard={onOpenLeaderboard} isConnected={isConnected} />
          </div>

          <div className="tw-hero-bottom-row">
            <div>
              <h1 className="tw-hero-headline">
                Own the board.
                <br />
                Outsmart the world.
              </h1>
              <p className="tw-hero-sub">
                A quiet, refined multiplayer board economy. Fair cryptographic dice, private
                rooms, live matchmaking, and smart AI bots — playable instantly in your browser.
              </p>
            </div>

            <div className="tw-hero-cta-group">
              <button
                type="button"
                className="tw-btn-coral tw-cta-primary"
                disabled={isBusy || !isConnected || !publicConfig.matchmakingEnabled}
                onClick={() => void handleStartMatch()}
                aria-label="Play Online — start matchmaking"
              >
                <span>Play Online</span>
                <IconArrowRight size={16} />
              </button>

              <button
                type="button"
                className="tw-btn-ghost-pill tw-cta-secondary"
                onClick={() => scrollToPlaySection('friends', !validNickname)}
              >
                <IconLock size={15} />
                <span>Play with Friends</span>
              </button>
            </div>
          </div>
        </div>

        {/* MINIMAL BOTTOM FEATURE STRIP */}
        <div className="tw-hero-strip" aria-label="Core highlights">
          <div className="tw-strip-item">
            <IconShield />
            <div>
              <strong>Fair cryptographic dice</strong>
              Every roll &amp; trade validated on the server.
            </div>
          </div>
          <div className="tw-strip-item">
            <IconSpark />
            <div>
              <strong>Instant guest play</strong>
              Zero installs; optional account for XP &amp; ranks.
            </div>
          </div>
          <div className="tw-strip-item">
            <IconLayers />
            <div>
              <strong>Three strategic boards</strong>
              Auctions, mortgages, trades &amp; 20+ rules.
            </div>
          </div>
          <div className="tw-strip-item">
            <IconDevices />
            <div>
              <strong>Built for every screen</strong>
              Fluid on iPhone, Android, tablet, Mac &amp; desktop.
            </div>
          </div>
        </div>
      </section>

      {/* BELOW THE FOLD — CLEAN PLAY STUDIO & BOARDS SHOWCASE */}
      <main className="tw-main-container">
        <section id="play-studio" className="home-mode-section" aria-label="Choose your play mode">
          <div className="tw-play-grid">
            <div className="tw-play-aside">
              <div>
                <span className="tw-section-kicker">Start a Match</span>
                <h2 className="tw-section-title">Choose how you play.</h2>
              </div>
              <p className="tw-section-desc">
                Jump into live matchmaking, host a private room with a 5-character invite code, or
                sharpen your strategy against fair AI opponents.
              </p>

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
                <span className="tw-helper-note">
                  {authUser
                    ? `Signed in as ${authUser.username} — wins & XP are saved automatically.`
                    : 'Playing as guest. Sign in anytime to save stats & leaderboard rank.'}
                </span>
              </div>

              {savedReconnectCreds && (
                <button
                  type="button"
                  className="tw-reconnect-btn"
                  disabled={isBusy || !isConnected}
                  onClick={() => void onReconnect(savedReconnectCreds)}
                >
                  <IconArrowRight size={15} />
                  <span>Reconnect to Room {savedReconnectCreds.roomCode}</span>
                </button>
              )}
            </div>

            <div className="panel-card tw-play-card">
              <div className="tw-tabs" role="tablist" aria-label="Play modes">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'match'}
                  className={`tw-tab ${mode === 'match' ? 'tw-tab--active' : ''}`}
                  onClick={() => setMode('match')}
                >
                  <IconGlobe size={15} />
                  <span>Online</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'friends'}
                  className={`tw-tab ${mode === 'friends' ? 'tw-tab--active' : ''}`}
                  onClick={() => setMode('friends')}
                >
                  <IconLock size={15} />
                  <span>Friends</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'bots'}
                  className={`tw-tab ${mode === 'bots' ? 'tw-tab--active' : ''}`}
                  onClick={() => setMode('bots')}
                >
                  <IconBot size={15} />
                  <span>vs Bots</span>
                </button>
              </div>

              {/* MODE: PLAY ONLINE */}
              {mode === 'match' && (
                <div className="tw-mode-panel">
                  {!publicConfig.matchmakingEnabled ? (
                    <div className="tw-searching-box">
                      <p className="tw-helper-note">
                        Public Play Online is currently paused on this server. Create a private
                        room or play vs Bots.
                      </p>
                    </div>
                  ) : isSearching && matchmakingStatus ? (
                    <div className="tw-searching-box">
                      <div className="tw-spinner" aria-hidden="true" />
                      <strong style={{ fontSize: '0.95rem' }}>Searching for players...</strong>
                      <span className="tw-helper-note">
                        Found {matchmakingStatus.queueSize} / {matchmakingStatus.targetPlayers}{' '}
                        players · {matchmakingStatus.gameSpeed === 'FAST' ? 'Fast' : 'Normal'} speed
                      </span>
                      <button
                        type="button"
                        className="tw-btn-ghost-pill"
                        style={{ padding: '8px 18px', fontSize: '0.82rem', marginTop: 4 }}
                        onClick={() => void onCancelQuickMatch()}
                      >
                        Cancel Search
                      </button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <span className="setting-label">Select Board</span>
                        <BoardSelectorCards
                          selectedMapId={matchMapId}
                          compact
                          onSelect={setMatchMapId}
                        />
                      </div>

                      <div className="tw-two-col">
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
                            Game Speed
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

                      <p className="tw-helper-note">
                        Review and fine-tune match rules in the confirmation modal once players are
                        matched.
                      </p>

                      <button
                        type="button"
                        className="tw-btn-coral"
                        style={{ width: '100%', padding: '14px 22px', fontSize: '0.95rem' }}
                        disabled={!validNickname || isBusy || !isConnected}
                        onClick={() => void handleStartMatch()}
                      >
                        <span>Find Online Match</span>
                        <IconArrowRight size={16} />
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* MODE: PLAY WITH FRIENDS */}
              {mode === 'friends' && (
                <div className="tw-mode-panel">
                  <button
                    type="button"
                    className="tw-btn-coral"
                    style={{ width: '100%', padding: '14px 22px', fontSize: '0.95rem' }}
                    disabled={!validNickname || isBusy || !isConnected}
                    onClick={() => void handleCreatePrivate()}
                  >
                    <IconLock size={16} />
                    <span>Create Private Room</span>
                  </button>

                  <div className="tw-divider">or join with invite code</div>

                  <form className="tw-join-row" onSubmit={(e) => void handleJoinSubmit(e)}>
                    <input
                      type="text"
                      className="input-field"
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
                      className="tw-btn-ghost-pill"
                      style={{ padding: '0 22px', whiteSpace: 'nowrap' }}
                      disabled={!validNickname || !validCode || isBusy || !isConnected}
                    >
                      Join Room
                    </button>
                  </form>
                </div>
              )}

              {/* MODE: PLAY WITH BOTS */}
              {mode === 'bots' && (
                <div className="tw-mode-panel">
                  <div className="tw-two-col">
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

                  <p className="tw-helper-note">
                    AI opponents follow identical server-authoritative rules and dice. Customize
                    all game settings in the lobby before starting.
                  </p>

                  <button
                    type="button"
                    className="tw-btn-coral"
                    style={{ width: '100%', padding: '14px 22px', fontSize: '0.95rem' }}
                    disabled={!validNickname || isBusy || !isConnected}
                    onClick={() => void handleCreateWithBots()}
                  >
                    <IconBot size={16} />
                    <span>Create Bot Match</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* THREE PLAYABLE BOARDS */}
        <section aria-label="Three playable boards">
          <div className="tw-section-header">
            <div>
              <span className="tw-section-kicker">Curated Worlds</span>
              <h2 className="tw-section-title">Three distinct boards.</h2>
            </div>
            <p className="tw-section-desc">
              Select any board to jump straight into matchmaking — powered by the same synchronized
              engine.
            </p>
          </div>
          <HomeBoardShowcase
            activeMapId={matchMapId}
            onSelectBoard={handleSelectBoardFromShowcase}
          />
        </section>

        {/* CLEAN LEARN & RULES STRIP */}
        <section className="tw-guide-strip" aria-label="Learn to play">
          <button type="button" className="tw-guide-card" onClick={onOpenHowToPlay}>
            <div>
              <strong>New to CapitalLoop?</strong>
              <span>Read the 5-minute How to Play guide</span>
            </div>
            <IconArrowRight size={18} />
          </button>
          <button type="button" className="tw-guide-card" onClick={onOpenRulesPage}>
            <div>
              <strong>Complete rulebook</strong>
              <span>Every auction, mortgage &amp; turn rule documented</span>
            </div>
            <IconArrowRight size={18} />
          </button>
        </section>

        {/* SUBTLE THEME CUSTOMIZER TRIGGER */}
        <div className="tw-utility-row">
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: '8px 16px', fontSize: '0.82rem' }}
            onClick={onOpenTheme}
            aria-label="Open theme customizer"
          >
            <IconPalette />
            <span>Customize Theme Colors</span>
          </button>
        </div>
      </main>

      {/* STUDIO FOOTER */}
      <SiteFooter onOpenRules={() => onOpenInfo('rules')} />
    </div>
  );
}
