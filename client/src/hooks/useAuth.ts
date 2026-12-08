import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchCurrentUser,
  login as apiLogin,
  logout as apiLogout,
  signup as apiSignup,
  type ClientUser,
} from '../services/authApi';

export interface AuthController {
  user: ClientUser | null;
  isAuthLoading: boolean;
  login: (identifier: string, password: string) => Promise<string | null>;
  signup: (username: string, email: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

/**
 * Optional account session state. Guests never log in and everything
 * gameplay-related works without an account — this hook only powers the
 * account chip, profile page and leaderboard highlight.
 */
export function useAuth(): AuthController {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const activeUserRef = useRef<ClientUser | null>(null);
  activeUserRef.current = user;

  const refreshUser = useCallback(async () => {
    const res = await fetchCurrentUser();
    setUser(res.ok && res.data ? res.data.user : null);
    setIsAuthLoading(false);
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(
    async (identifier: string, password: string): Promise<string | null> => {
      const res = await apiLogin(identifier, password);
      if (!res.ok || !res.data) return res.error ?? 'Login failed. Try again.';
      setUser(res.data.user);
      return null;
    },
    [],
  );

  const signup = useCallback(
    async (username: string, email: string, password: string): Promise<string | null> => {
      const res = await apiSignup(username, email, password);
      if (!res.ok || !res.data) return res.error ?? 'Sign up failed. Try again.';
      setUser(res.data.user);
      return null;
    },
    [],
  );

  const logout = useCallback(async () => {
    await apiLogout();
    setUser(null);
  }, []);

  return { user, isAuthLoading, login, signup, logout, refreshUser };
}
