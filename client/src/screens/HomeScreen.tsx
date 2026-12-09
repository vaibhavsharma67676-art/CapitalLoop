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
import { fetchLeaderboard, type LeaderboardRow } from '../services/authApi';
import { loadNickname } from '../services/sessionStorage';
import type { ThemeMode } from '../types/theme';
import type { ClientUser } from '../services/authApi';
import { getStoredLanguage, t, type Language } from '../i18n/strings';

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
  const [mode, setMode] = useState<HomeModeTab>('match'); // Play Online is the default
  const [nickname, setNickname] = useState<string>(() => authUser?.username ?? loadNickname());
  const [roomCode, setRoomCode] = useState<string>(initialJoinCode.toUpperCase());
  const [lang, setLang] = useState<Language>(() => getStoredLanguage());

  // Play Online preferences (all 3 boards supported)
  const [matchMapId, setMatchMapId] = useState<MapId>('classic-metro');
  const [matchSpeed, setMatchSpeed] = useState<GameSpeed>('NORMAL');
  const [matchTargetPlayers, setMatchTargetPlayers] = useState<number>(2);

  // Play With Bots setup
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

  // Selecting a board from the homepage showcase sets it as the Play Online
  // board and switches the user to the Play Online tab.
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
    <div className="home-screen">
      {/* PREMIUM MINIMAL HEADER — Logo, account, Info, Theme, Sound */}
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
          <button type="button" onClick={onOpenHowToPlay}>{t('nav_howToPlay', lang)}</button>
          <button type="button" onClick={() => {
            const el = document.getElementById('home-features');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}>{t('nav_features', lang)}</button>
          <button type="button" onClick={onOpenLeaderboard}>{t('nav_leaderboard', lang)}</button>
          <button type="button" onClick={() => {
            const el = document.getElementById('home-about');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}>{t('nav_about', lang)}</button>
        </nav>

        <div className="site-header-actions">
          <button
            type="button"
            className="icon-btn"
            title={lang === 'EN' ? 'हिंदी में देखें' : 'Switch to English'}
            onClick={() => {
              const next = lang === 'EN' ? 'HI' : 'EN';
              setLang(next);
              if (typeof window !== 'undefined') {
                window.localStorage.setItem('capitalloop-lang', next);
                window.dispatchEvent(new Event('capitalloop-lang-change'));
              }
            }}
            aria-label="Toggle language"
          >
            <span style={{ fontSize: '0.74rem', fontWeight: 800 }}>{lang === 'EN' ? 'EN' : 'हि'}</span>
          </button>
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
              <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenLogin}>
                Log in
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenLogin}>
                Sign up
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

      <div className="home-hero-premium">
        <div className="home-hero-main">
          <span className="home-hero-eyebrow">
            <BrandDiceIcon size={14} /> {t('hero_eyebrow', lang)}
          </span>
          <h1 className="home-hero-title">{t('hero_title', lang)}</h1>
          <p className="home-hero-subtitle">
            {t('hero_subtitle', lang)}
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
            <span
              className="badge-pill"
              style={{
                background: 'rgba(245, 158, 11, 0.18)',
                color: '#f59e0b',
                marginTop: 4,
              }}
            >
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

      {/* HOW TO PLAY — 4 steps */}
      <section id="home-howto" className="home-howto-steps" aria-label="How to play">
        <h2 className="home-section-title">{t('section_howToPlay_title', lang)}</h2>
        <p className="home-section-subtitle">{t('section_howToPlay_sub', lang)}</p>
        <div className="home-steps-grid">
          <div className="home-step-card">
            <span className="home-step-num">1</span>
            <h4>{t('step1_title', lang)}</h4>
            <p>{t('step1_desc', lang)}</p>
          </div>
          <div className="home-step-card">
            <span className="home-step-num">2</span>
            <h4>{t('step2_title', lang)}</h4>
            <p>{t('step2_desc', lang)}</p>
          </div>
          <div className="home-step-card">
            <span className="home-step-num">3</span>
            <h4>{t('step3_title', lang)}</h4>
            <p>{t('step3_desc', lang)}</p>
          </div>
          <div className="home-step-card">
            <span className="home-step-num">4</span>
            <h4>{t('step4_title', lang)}</h4>
            <p>{t('step4_desc', lang)}</p>
          </div>
        </div>
      </section>

      {/* MODE SELECTOR SECTION — wraps nickname + chosen mode + settings */}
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
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              {authUser
                ? `Signed in as ${authUser.username} — your stats & XP are tracked.`
                : 'Guest player — no account needed. Create one anytime for stats & XP.'}
            </span>
          </div>

          {/* 3-Mode Portrait Selector */}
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

          {/* MODE B: PLAY ONLINE (Supports all 3 Boards + Pre-Game Settings Stage) */}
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

      {/* Why players stay: feature highlights */}
      {/* FEATURES — 5 cards */}
      <section id="home-features" className="home-features" aria-label="Features">
        <h2 className="home-section-title">{t('section_features_title', lang)}</h2>
        <p className="home-section-subtitle">{t('section_features_sub', lang)}</p>
        <div className="home-features-grid">
          <div className="home-feature-card">
            <span className="home-feature-icon">🌐</span>
            <h4>{t('feat_multiplayer_title', lang)}</h4>
            <p>{t('feat_multiplayer_desc', lang)}</p>
          </div>
          <div className="home-feature-card">
            <span className="home-feature-icon">🤝</span>
            <h4>{t('feat_trading_title', lang)}</h4>
            <p>{t('feat_trading_desc', lang)}</p>
          </div>
          <div className="home-feature-card">
            <span className="home-feature-icon">🏠</span>
            <h4>{t('feat_build_title', lang)}</h4>
            <p>{t('feat_build_desc', lang)}</p>
          </div>
          <div className="home-feature-card">
            <span className="home-feature-icon">🏆</span>
            <h4>{t('feat_leaderboard_title', lang)}</h4>
            <p>{t('feat_leaderboard_desc', lang)}</p>
          </div>
          <div className="home-feature-card">
            <span className="home-feature-icon">🌍</span>
            <h4>{t('feat_lang_title', lang)}</h4>
            <p>{t('feat_lang_desc', lang)}</p>
          </div>
        </div>
      </section>

      {/* ABOUT TEASER */}
      <section id="home-about" className="home-about-teaser" aria-label="About CapitalLoop">
        <h2 className="home-section-title">{t('section_about_title', lang)}</h2>
        <p className="home-section-subtitle">{t('section_about_desc', lang)}</p>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => onOpenInfo('about')}
          style={{ marginTop: 12 }}
        >
          {lang === 'HI' ? 'और पढ़ें' : 'Learn More'}
        </button>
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

      {/* Theme customizer (kept accessible from the home page, but moved out of
          the minimal header to keep the header premium and uncluttered). */}
      <div style={{ width: '100%', maxWidth: 540, margin: '18px auto 0', display: 'flex', justifyContent: 'center' }}>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onOpenTheme}
          aria-label="Open theme customizer"
        >
          <PaletteIcon size={14} /> Customize Theme Colors
        </button>
      </div>

      {/* PREMIUM FOOTER */}
      <SiteFooter onOpenRules={() => onOpenInfo('rules')} />

      <div className="home-floating-icons" aria-hidden="true">
        <ChestIcon size={44} />
        <span style={{ fontSize: '2.6rem', fontWeight: 900, color: '#3B82F6' }}>?</span>
        <BrandDiceIcon size={44} />
        <span style={{ fontSize: '2.4rem', fontWeight: 900, color: '#60A5FA' }}>$</span>
      </div>
    </div>
  );
}
