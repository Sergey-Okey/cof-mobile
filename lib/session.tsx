import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';

import { apiRequest, clearToken, getToken, saveToken } from './api';

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  avatar?: string;
};

type AuthValue = {
  user: SessionUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        if (token) {
          const data = await apiRequest<{ user: SessionUser | null }>('/api/auth/session');
          if (!cancelled && data.user) setUser(data.user);
          else await clearToken();
        }
      } catch {
        await clearToken();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<{ user: SessionUser; session: string }>(
      '/api/auth/mobile-login',
      { method: 'POST', body: JSON.stringify({ email, password }) },
    );
    await saveToken(data.session);
    setUser(data.user);
  }, []);

  const signOut = useCallback(async () => {
    await clearToken();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useSession(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider is missing');
  return value;
}
