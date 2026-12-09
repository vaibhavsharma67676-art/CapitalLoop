import { useState, type FormEvent } from 'react';
import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import type { ThemeMode } from '../types/theme';

interface AuthPageProps {
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  onNavigateHome: () => void;
  onLogin: (identifier: string, password: string) => Promise<string | null>;
  onSignup: (username: string, email: string, password: string) => Promise<string | null>;
}

type AuthTab = 'login' | 'signup';

/**
 * Optional account sign-in page. Guest play is never blocked — this page
 * exists purely for players who want persistent stats, XP levels, match
 * history and leaderboard ranking.
 */
export function AuthPage({
  themeMode,
  onToggleTheme,
  onNavigateHome,
  onLogin,
  onSignup,
}: AuthPageProps) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);

    if (tab === 'login') {
      if (!identifier.trim() || !password) {
        setError('Enter your username/email and password.');
        return;
      }
    } else {
      if (username.trim().length < 3) {
        setError('Username must be at least 3 characters.');
        return;
      }
      if (!/^[a-zA-Z0-9_-]+$/.test(username.trim())) {
        setError('Username can use letters, numbers, _ and - only.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Enter a valid email address.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
    }

    setBusy(true);
    const result =
      tab === 'login'
        ? await onLogin(identifier.trim(), password)
        : await onSignup(username.trim(), email.trim(), password);
    setBusy(false);

    if (result) {
      setError(result);
      return;
    }
    onNavigateHome();
  };

  return (
    <>
      <SiteHeader
        themeMode={themeMode}
        onToggleTheme={onToggleTheme}
        onOpenInfo={() => undefined}
        onNavigateHome={onNavigateHome}
      />

      <main className="auth-page">
        <section className="auth-card" aria-labelledby="auth-title">
          <CapitalLoopLogo variant="full" size={40} />
          <h1 id="auth-title">{tab === 'login' ? 'Welcome back' : 'Create your account'}</h1>
          <p className="auth-sub">
            Optional — you can always play as a guest. An account saves your XP level, stats,
            match history and leaderboard rank.
          </p>

          <div className="auth-tabs" role="tablist" aria-label="Login or sign up">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'login'}
              className={`auth-tab ${tab === 'login' ? 'active' : ''}`}
              onClick={() => {
                setTab('login');
                setError(null);
              }}
            >
              Log in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'signup'}
              className={`auth-tab ${tab === 'signup' ? 'active' : ''}`}
              onClick={() => {
                setTab('signup');
                setError(null);
              }}
            >
              Sign up
            </button>
          </div>

          <form className="auth-form" onSubmit={(e) => void handleSubmit(e)}>
            {tab === 'login' ? (
              <label className="auth-field">
                <span>Username or email</span>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="YourPlayer or you@example.com"
                  autoComplete="username"
                  maxLength={254}
                  required
                />
              </label>
            ) : (
              <>
                <label className="auth-field">
                  <span>Username</span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="3–18 letters, numbers, _ or -"
                    autoComplete="username"
                    maxLength={18}
                    required
                  />
                </label>
                <label className="auth-field">
                  <span>Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    maxLength={254}
                    required
                  />
                </label>
              </>
            )}

            <label className="auth-field">
              <span>Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={tab === 'signup' ? 'At least 8 characters' : 'Your password'}
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                maxLength={200}
                required
              />
            </label>

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-lg auth-submit" disabled={busy}>
              {busy ? 'Please wait…' : tab === 'login' ? 'Log in' : 'Create account'}
            </button>
          </form>

          <button type="button" className="btn btn-ghost btn-sm auth-guest" onClick={onNavigateHome}>
            Continue as guest — no account needed
          </button>
        </section>
      </main>

      <SiteFooter onOpenRules={() => undefined} />
    </>
  );
}

export default AuthPage;
