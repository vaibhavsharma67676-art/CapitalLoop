import { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ConnectionBanner } from './components/ConnectionBanner';
import { ThemeCustomizer } from './components/ThemeCustomizer';
import { ToastContainer } from './components/ToastContainer';
import { useAuth } from './hooks/useAuth';
import { useGameSession } from './hooks/useGameSession';
import { useTheme } from './hooks/useTheme';
import { AboutLegalModal, type InfoModalTab } from './modals/AboutLegalModal';
import { ModalShell } from './modals/ModalShell';
import { RoomRouterPage } from './pages/RoomRouterPage';

export function App() {
  const session = useGameSession();
  const auth = useAuth();
  const themeState = useTheme();
  const [themeOpen, setThemeOpen] = useState(false);
  const [infoTab, setInfoTab] = useState<InfoModalTab | null>(null);

  return (
    <ErrorBoundary>
      <ConnectionBanner isConnected={session.isConnected} />
      <RoomRouterPage
        session={session}
        auth={auth}
        themeMode={themeState.theme.mode}
        onToggleTheme={themeState.toggleMode}
        onOpenTheme={() => setThemeOpen(true)}
        onOpenInfo={(tab = 'about') => setInfoTab(tab)}
      />

      {themeOpen && (
        <ModalShell
          title="Theme Customization"
          subtitle="Changes apply immediately across all screens and save automatically"
          wide
          onClose={() => setThemeOpen(false)}
        >
          <ThemeCustomizer
            theme={themeState.theme}
            onSetMode={themeState.setMode}
            onUpdateField={themeState.updateField}
            onUpdateGroupColor={themeState.updateGroupColor}
            onReset={themeState.resetTheme}
          />
        </ModalShell>
      )}

      {infoTab && (
        <AboutLegalModal
          initialTab={infoTab}
          onClose={() => setInfoTab(null)}
        />
      )}

      <ToastContainer toasts={session.toasts} onDismiss={session.dismissToast} />
    </ErrorBoundary>
  );
}

export default App;
