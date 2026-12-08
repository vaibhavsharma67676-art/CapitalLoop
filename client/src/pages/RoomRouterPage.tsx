import { lazy, Suspense, useEffect, useState } from 'react';
import type { GameSessionController } from '../hooks/useGameSession';
import type { AuthController } from '../hooks/useAuth';
import type { InfoModalTab } from '../modals/AboutLegalModal';
import { QuickMatchSetupModal } from '../modals/QuickMatchSetupModal';
import { applySeoMeta, resetSeoMetaToHome } from '../services/seo';
import { GameScreen } from '../screens/GameScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { LobbyScreen } from '../screens/LobbyScreen';
import type { ThemeMode } from '../types/theme';
import { ConnectionBanner } from '../components/ConnectionBanner';
import { JoinRedirectPage } from './JoinRedirectPage';
import { PublicPagesRouter, isPublicLegalPath } from './PublicPagesRouter';

// Route-level code splitting: account & content pages load on demand.
const AuthPage = lazy(() => import('../screens/AuthPage'));
const ProfilePage = lazy(() => import('../screens/ProfilePage'));
const LeaderboardPage = lazy(() => import('../screens/LeaderboardPage'));

interface RoomRouterPageProps {
  session: GameSessionController;
  auth: AuthController;
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  onOpenTheme: () => void;
  onOpenInfo: (tab?: InfoModalTab) => void;
}

function navigateTo(path: string): void {
  if (typeof window === 'undefined') return;
  if (window.location.pathname !== path) {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
  window.scrollTo({ top: 0 });
}

/**
 * CapitalLoop top-level router.
 *
 * Routing rules (all client-side, no React Router needed):
 *   1. If the user is in an active room → render the in-game flow (lobby / quick-match setup / game).
 *   2. Else if pathname is a public page (legal/content/leaderboard/auth/profile) → render it.
 *   3. Else if pathname is /join/:code or /room/:code → render the join redirect page.
 *   4. Otherwise → render the home screen.
 */
export function RoomRouterPage({
  session,
  auth,
  themeMode,
  onToggleTheme,
  onOpenTheme,
  onOpenInfo,
}: RoomRouterPageProps) {
  const { room, credentials } = session;
  const [pathname, setPathname] = useState<string>(
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );

  // Re-read pathname on popstate (browser back/forward) and on hashchange.
  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', onPop);
    };
  }, []);

  // When the user is NOT inside a room AND NOT on a public page,
  // ensure the SEO meta is reset to the home default.
  useEffect(() => {
    if (room && credentials) return; // in-game: skip SEO home reset
    if (isPublicLegalPath(pathname)) return; // legal page manages its own SEO
    if (pathname === '/leaderboard') {
      applySeoMeta({
        title: 'Live Leaderboard — Top CapitalLoop Players',
        description:
          'CapitalLoop live leaderboard: top players by wins, XP level and win rate. Rankings update as matches end — 100% server-validated and cheat-proof.',
        path: '/leaderboard',
      });
      return;
    }
    if (pathname === '/profile' || pathname === '/login' || pathname === '/signup') {
      // Private account pages get minimal meta; noindex for /profile.
      applySeoMeta({
        title: 'Your Profile',
        description: 'Your CapitalLoop player profile, stats and match history.',
        path: '/',
      });
      return;
    }
    resetSeoMetaToHome();
  }, [room, credentials, pathname]);

  const headerUser = auth.user
    ? { username: auth.user.username, avatarUrl: auth.user.avatarUrl, level: auth.user.level }
    : null;

  // --- 1. Active room flow ---------------------------------------------------
  if (room && credentials) {
    if (room.status === 'MATCH_SETUP') {
      return (
        <QuickMatchSetupModal
          room={room}
          myPlayerId={credentials.playerId}
          onUpdateSettings={session.updateSettings}
          onSetReady={session.setReady}
          onStartGame={session.startGame}
          onLeaveRoom={session.leaveRoom}
        />
      );
    }

    if (room.status === 'LOBBY' || !room.gameState) {
      return (
        <LobbyScreen
          room={room}
          myPlayerId={credentials.playerId}
          themeMode={themeMode}
          onToggleTheme={onToggleTheme}
          onSetReady={session.setReady}
          onUpdateProfile={session.updateProfile}
          onUpdateSettings={session.updateSettings}
          onToggleLock={session.toggleLock}
          onKickPlayer={session.kickPlayer}
          onAddBot={session.addBot}
          onRemoveBot={session.removeBot}
          onUpdateBotDifficulty={session.updateBotDifficulty}
          onStartGame={session.startGame}
          onLeaveRoom={session.leaveRoom}
          onSendChat={session.sendChat}
          onOpenTheme={onOpenTheme}
          onOpenInfo={onOpenInfo}
          onCopied={(label) => session.pushToast('success', label)}
        />
      );
    }

    return (
      <GameScreen
        room={room}
        gameState={room.gameState}
        myPlayerId={credentials.playerId}
        isRollingDice={session.isRollingDice}
        themeMode={themeMode}
        tradeBanner={session.tradeBanner}
        vacationNotice={session.vacationNotice}
        onDismissTradeBanner={session.dismissTradeBanner}
        onDismissVacationNotice={session.dismissVacationNotice}
        onToggleTheme={onToggleTheme}
        onAction={session.sendGameAction}
        onSendChat={session.sendChat}
        onReturnToLobby={session.returnToLobby}
        onLeaveRoom={session.leaveRoom}
        onOpenTheme={onOpenTheme}
        onOpenInfo={onOpenInfo}
        onCopied={(label) => session.pushToast('success', label)}
      />
    );
  }

  // --- 2. Public trust, legal & content pages --------------------------------
  if (isPublicLegalPath(pathname)) {
    return (
      <PublicPagesRouter
        path={pathname}
        themeMode={themeMode}
        user={headerUser}
        onToggleTheme={onToggleTheme}
        onOpenInfo={onOpenInfo}
        onNavigateHome={() => navigateTo('/')}
        onOpenProfile={() => navigateTo('/profile')}
        onOpenLogin={() => navigateTo('/login')}
        onLogout={() => void auth.logout().then(() => navigateTo('/'))}
      />
    );
  }

  // --- 2b. Account pages -------------------------------------------------------
  if (pathname === '/login' || pathname === '/signup') {
    return (
      <Suspense fallback={<div className="route-loading">Loading…</div>}>
        <AuthPage
          themeMode={themeMode}
          onToggleTheme={onToggleTheme}
          onNavigateHome={() => navigateTo('/')}
          onLogin={auth.login}
          onSignup={auth.signup}
        />
      </Suspense>
    );
  }

  if (pathname === '/profile') {
    return (
      <Suspense fallback={<div className="route-loading">Loading…</div>}>
        <ProfilePage
          themeMode={themeMode}
          onToggleTheme={onToggleTheme}
          onNavigateHome={() => navigateTo('/')}
          onNavigateLeaderboard={() => navigateTo('/leaderboard')}
          onOpenLogin={() => navigateTo('/login')}
          onLogout={() => void auth.logout().then(() => navigateTo('/'))}
          onAvatarChanged={() => void auth.refreshUser()}
          pushToast={session.pushToast}
        />
      </Suspense>
    );
  }

  if (pathname === '/leaderboard') {
    return (
      <Suspense fallback={<div className="route-loading">Loading leaderboard…</div>}>
        <LeaderboardPage
          themeMode={themeMode}
          onToggleTheme={onToggleTheme}
          onNavigateHome={() => navigateTo('/')}
          onOpenLogin={() => navigateTo('/login')}
          myUserId={auth.user?.id ?? null}
          headerUser={headerUser}
          onOpenProfile={() => navigateTo('/profile')}
          onLogout={() => void auth.logout()}
        />
      </Suspense>
    );
  }

  // --- 3. /join/:code and /room/:code invite links --------------------------
  const joinMatch = pathname.match(/^\/(?:join|room)\/([A-Za-z0-9]{5})$/i);
  if (joinMatch && joinMatch[1]) {
    return (
      <JoinRedirectPage
        roomCode={joinMatch[1].toUpperCase()}
        session={session}
        themeMode={themeMode}
        onToggleTheme={onToggleTheme}
        onOpenTheme={onOpenTheme}
        onOpenInfo={onOpenInfo}
        authUser={auth.user}
        onOpenLogin={() => navigateTo('/login')}
        onOpenProfile={() => navigateTo('/profile')}
        onOpenLeaderboard={() => navigateTo('/leaderboard')}
        onOpenHowToPlay={() => navigateTo('/how-to-play')}
        onOpenRulesPage={() => navigateTo('/rules')}
        onLogout={() => void auth.logout()}
      />
    );
  }

  // --- 4. Home screen --------------------------------------------------------
  return (
    <HomeScreen
      isConnected={session.isConnected}
      isBusy={session.isBusy}
      savedReconnectCreds={session.savedReconnectCreds}
      matchmakingStatus={session.matchmakingStatus}
      publicConfig={session.publicConfig}
      themeMode={themeMode}
      onToggleTheme={onToggleTheme}
      authUser={auth.user}
      onOpenLogin={() => navigateTo('/login')}
      onOpenProfile={() => navigateTo('/profile')}
      onOpenLeaderboard={() => navigateTo('/leaderboard')}
      onOpenHowToPlay={() => navigateTo('/how-to-play')}
      onOpenRulesPage={() => navigateTo('/rules')}
      onLogout={() => void auth.logout()}
      onCreateRoom={session.createPrivateRoom}
      onJoinRoom={session.joinPrivateRoom}
      onStartQuickMatch={session.startQuickMatch}
      onCancelQuickMatch={session.cancelQuickMatch}
      onReconnect={session.reconnectRoom}
      onOpenTheme={onOpenTheme}
      onOpenInfo={onOpenInfo}
    />
  );
}

/** Graceful disconnect/reconnection banner (global, outside routed pages). */
export function ConnectionStatusBanner({ isConnected }: { isConnected: boolean }) {
  return <ConnectionBanner isConnected={isConnected} />;
}
