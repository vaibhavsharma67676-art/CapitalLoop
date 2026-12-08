import { useEffect, useRef, useState } from 'react';
import type { GameSessionController } from '../hooks/useGameSession';
import type { InfoModalTab } from '../modals/AboutLegalModal';
import { HomeScreen } from '../screens/HomeScreen';
import type { ThemeMode } from '../types/theme';
import type { ClientUser } from '../services/authApi';

interface JoinRedirectPageProps {
  roomCode: string;
  session: GameSessionController;
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  onOpenTheme: () => void;
  onOpenInfo: (tab?: InfoModalTab) => void;
  authUser: ClientUser | null;
  onOpenLogin: () => void;
  onOpenProfile: () => void;
  onOpenLeaderboard: () => void;
  onOpenHowToPlay: () => void;
  onOpenRulesPage: () => void;
  onLogout: () => void;
}

export function JoinRedirectPage({
  roomCode,
  session,
  themeMode,
  onToggleTheme,
  onOpenTheme,
  onOpenInfo,
  authUser,
  onOpenLogin,
  onOpenProfile,
  onOpenLeaderboard,
  onOpenHowToPlay,
  onOpenRulesPage,
  onLogout,
}: JoinRedirectPageProps) {
  const [inviteNote, setInviteNote] = useState<string | null>(null);
  const pushToastRef = useRef(session.pushToast);
  pushToastRef.current = session.pushToast;

  useEffect(() => {
    let active = true;
    const normalized = roomCode.trim().toUpperCase();
    fetch(`/api/rooms/${encodeURIComponent(normalized)}/validate`)
      .then((res) => res.json() as Promise<{ exists: boolean; joinable: boolean; reason?: string }>)
      .then((data) => {
        if (!active) return;
        if (!data.joinable && data.reason) {
          setInviteNote(data.reason);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [roomCode]);

  useEffect(() => {
    if (inviteNote) {
      pushToastRef.current('warning', inviteNote);
    }
  }, [inviteNote]);

  return (
    <HomeScreen
      initialJoinCode={roomCode}
      isConnected={session.isConnected}
      isBusy={session.isBusy}
      savedReconnectCreds={session.savedReconnectCreds}
      matchmakingStatus={session.matchmakingStatus}
      publicConfig={session.publicConfig}
      themeMode={themeMode}
      onToggleTheme={onToggleTheme}
      authUser={authUser}
      onOpenLogin={onOpenLogin}
      onOpenProfile={onOpenProfile}
      onOpenLeaderboard={onOpenLeaderboard}
      onOpenHowToPlay={onOpenHowToPlay}
      onOpenRulesPage={onOpenRulesPage}
      onLogout={onLogout}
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
