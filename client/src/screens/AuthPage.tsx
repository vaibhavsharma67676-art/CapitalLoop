import { useState, type FormEvent } from 'react';
import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { resetPassword } from '../services/authApi';
import type { ThemeMode } from '../types/theme';

interface AuthPageProps {
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  onNavigateHome: () => void;
  onLogin: (identifier: string, password: string) => Promise<string | null>;
  onSignup: (username: string, email: string, password: string) => Promise<string | null>;
}

type AuthTab = 'login' | 'signup' | 'forgot';

function EyeIcon({ visible }: { visible: boolean }) {
  if (visible) {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
    );
  }
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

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
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setError(null);
    setSuccessMsg(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setSuccessMsg(null);

    if (tab === 'login') {
      if (!identifier.trim() || !password) {
        setError('Enter your username/email and password.');
        return;
      }
      setBusy(true);
      const result = await onLogin(identifier.trim(), password);
      setBusy(false);
      if (result) {
        setError(result);
        return;
      }
      onNavigateHome();
      return;
    }

    if (tab === 'signup') {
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
      setBusy(true);
      const result = await onSignup(username.trim(), email.trim(), password);
      setBusy(false);
      if (result) {
        setError(result);
        return;
      }
      onNavigateHome();
      return;
    }

    // In-app Forgot Password flow
    if (username.trim().length < 3) {
      setError('Enter your account username.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter your registered email address.');
      return;
    }
    if (password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('New password and confirm password do not match.');
      return;
    }

    setBusy(true);
    const res = await resetPassword(username.trim(), email.trim(), password);
    setBusy(false);

    if (!res.ok) {
      setError(res.error ?? 'Could not reset password. Please check your details.');
      return;
    }

    const recoveredUsername = username.trim();
    setIdentifier(recoveredUsername);
    setTab('login');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setSuccessMsg('Password updated! Log in with your new password.');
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
          <h1 id="auth-title">
            {tab === 'login'
              ? 'Welcome back'
              : tab === 'signup'
                ? 'Create your account'
                : 'Reset your password'}
          </h1>
          <p className="auth-sub">
            {tab === 'forgot'
              ? 'Verify your username and registered email address to set a new password right here.'
              : 'Optional — you can always play as a guest. An account saves your XP level, stats, match history and leaderboard rank.'}
          </p>

          {tab !== 'forgot' && (
            <div className="auth-tabs" role="tablist" aria-label="Login or sign up">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'login'}
                className={`auth-tab ${tab === 'login' ? 'active' : ''}`}
                onClick={() => switchTab('login')}
              >
                Log in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'signup'}
                className={`auth-tab ${tab === 'signup' ? 'active' : ''}`}
                onClick={() => switchTab('signup')}
              >
                Sign up
              </button>
            </div>
          )}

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
                    placeholder={
                      tab === 'forgot'
                        ? 'Your registered username'
                        : '3–18 letters, numbers, _ or -'
                    }
                    autoComplete="username"
                    maxLength={18}
                    required
                  />
                </label>
                <label className="auth-field">
                  <span>{tab === 'forgot' ? 'Registered email' : 'Email'}</span>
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

            <div className="auth-field">
              <div className="auth-field-header">
                <label htmlFor="auth-password-input">
                  {tab === 'forgot' ? 'New password' : 'Password'}
                </label>
                {tab === 'login' && (
                  <button
                    type="button"
                    className="auth-forgot-link"
                    onClick={() => switchTab('forgot')}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="auth-password-wrap">
                <input
                  id="auth-password-input"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tab === 'login' ? 'Your password' : 'At least 8 characters'}
                  autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                  maxLength={200}
                  required
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  <EyeIcon visible={showPassword} />
                </button>
              </div>
            </div>

            {tab === 'forgot' && (
              <div className="auth-field">
                <label htmlFor="auth-confirm-password-input">Confirm new password</label>
                <div className="auth-password-wrap">
                  <input
                    id="auth-confirm-password-input"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    autoComplete="new-password"
                    maxLength={200}
                    required
                  />
                  <button
                    type="button"
                    className="auth-password-toggle"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    title={showConfirmPassword ? 'Hide password' : 'Show password'}
                  >
                    <EyeIcon visible={showConfirmPassword} />
                  </button>
                </div>
              </div>
            )}

            {successMsg && (
              <p className="auth-success" role="status">
                {successMsg}
              </p>
            )}

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-lg auth-submit" disabled={busy}>
              {busy
                ? 'Please wait…'
                : tab === 'login'
                  ? 'Log in'
                  : tab === 'signup'
                    ? 'Create account'
                    : 'Reset password'}
            </button>

            {tab === 'forgot' && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy}
                onClick={() => switchTab('login')}
              >
                ← Back to Log in
              </button>
            )}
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
