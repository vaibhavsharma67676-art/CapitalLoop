import { useEffect, useState } from 'react';
import type { GameSessionController } from '../hooks/useGameSession';
import type { InfoModalTab } from '../modals/AboutLegalModal';
import { QuickMatchSetupModal } from '../modals/QuickMatchSetupModal';
import { resetSeoMetaToHome } from '../services/seo';
import { GameScreen } from '../screens/GameScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { LobbyScreen } from '../screens/LobbyScreen';
import type { ThemeMode } from '../types/theme';
import { JoinRedirectPage } from './JoinRedirectPage';
import { PublicPagesRouter, isPublicLegalPath } from './PublicPagesRouter';

interface RoomRouterPageProps {
  session: GameSessionController;
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  onOpenTheme: () => void;
  onOpenInfo: (tab?: InfoModalTab) => void;
}

/**
 * CapitalLoop top-level router.
 *
 * Routing rules (all client-side, no React Router needed):
 *   1. If the user is in an active room → render the in-game flow (lobby / quick-match setup / game).
 *   2. Else if pathname is /faq, /privacy, /terms, /about, /contact, /disclaimer → render the
 *      corresponding public trust & legal page (with SiteHeader at top and SiteFooter at bottom).
 *   3. Else if pathname is /join/:code or /room/:code → render the join redirect page.
 *   4. Otherwise → render the home screen.
 *
 * SEO meta tags are kept in sync via the seo service: home resets to the site-wide default,
 * each legal page applies its own unique title + description + canonical URL.
 */
export function RoomRouterPage({
  session,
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

  // When the user is NOT inside a room AND NOT on a public legal page,
  // ensure the SEO meta is reset to the home default.
  useEffect(() => {
    if (room && credentials) return; // in-game: skip SEO home reset
    if (isPublicLegalPath(pathname)) return; // legal page manages its own SEO
    resetSeoMetaToHome();
  }, [room, credentials, pathname]);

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

  // --- 2. Public trust & legal pages ----------------------------------------
  if (isPublicLegalPath(pathname)) {
    const navigateHome = () => {
      if (typeof window !== 'undefined') {
        window.history.pushState({}, '', '/');
        setPathname('/');
        window.scrollTo({ top: 0 });
      }
    };
    return (
      <PublicPagesRouter
        path={pathname}
        themeMode={themeMode}
        onToggleTheme={onToggleTheme}
        onOpenInfo={onOpenInfo}
        onNavigateHome={navigateHome}
      />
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
