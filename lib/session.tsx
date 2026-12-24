import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { LOCAL_DEV_ENABLED } from './devMode';
import { ApiError, apiRead, apiRequest, clearToken, getToken, saveToken, setLocalDevActive } from './api';

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  avatar?: string;
  code?: string;
  bio?: string;
};

type AuthValue = {
  user: SessionUser | null;
  loading: boolean;
  devMode: boolean;
  startDev: () => boolean;
  restoreFailed: boolean;
  retryRestore: () => Promise<void>;
  signIn: (email: string, password: string, turnstileToken?: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (fields: Pick<SessionUser, 'name' | 'email' | 'avatar' | 'bio'>) => Promise<void>;
  // Устанавливает готовую сессию (например, после подтверждения email при
  // регистрации, когда пароль вводить повторно не нужно).
  applyAuth: (token: string, user: SessionUser) => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [status, setStatus] = useState<'loading' | 'failed' | 'ready'>('loading');
  const [devMode, setDevMode] = useState(false);
  const devModeActive = useRef(false);
  const pending = useRef<AbortController | null>(null);

  const cancelRestore = useCallback(() => {
    pending.current?.abort();
    pending.current = null;
  }, []);

  const retryRestore = useCallback(async () => {
    if (pending.current || devModeActive.current) return;
    const request = new AbortController();
    pending.current = request;
    setStatus('loading');
    try {
      const token = await getToken();
      if (pending.current !== request) return;
      if (token) {
        const result = await apiRead<{ user: SessionUser | null }>('/api/auth/session', request)
          .catch((error) => {
            if (error instanceof ApiError && error.status === 401) return { user: null };
            throw error;
          });
        if (pending.current !== request) return;
        if (result.user === null) await clearToken();
        else if (result.user?.id) setUser(result.user);
        else throw new Error('Некорректный ответ сервера');
      }
      if (pending.current === request) setStatus('ready');
    } catch {
      if (pending.current === request) setStatus('failed');
    } finally {
      if (pending.current === request) pending.current = null;
    }
  }, []);

  useEffect(() => {
    const startup = setTimeout(() => void retryRestore(), 0);
    return () => { clearTimeout(startup); cancelRestore(); setLocalDevActive(false); };
  }, [cancelRestore, retryRestore]);

  const startDev = useCallback(() => {
    if (!LOCAL_DEV_ENABLED || user || status === 'loading' || devModeActive.current) return false;
    cancelRestore();
    devModeActive.current = true;
    setLocalDevActive(true);
    setDevMode(true);
    setStatus('ready');
    return true;
  }, [cancelRestore, status, user]);

  const applyAuth = useCallback(async (token: string, nextUser: SessionUser) => {
    cancelRestore();
    await saveToken(token);
    setUser(nextUser);
    setStatus('ready');
  }, [cancelRestore]);

  const signIn = useCallback(async (email: string, password: string, turnstileToken = '') => {
    const data = await apiRequest<{ user: SessionUser; session: string }>(
      '/api/auth/mobile-login',
      { method: 'POST', body: JSON.stringify({ email, password, turnstileToken }) },
    );
    await applyAuth(data.session, data.user);
  }, [applyAuth]);

  const updateProfile: AuthValue['updateProfile'] = useCallback(async (fields) => {
    if (!user || devModeActive.current) throw new Error('Войдите в аккаунт');
    const result = await apiRequest<{ user: SessionUser }>('/api/auth/account', {
      method: 'PATCH', body: JSON.stringify(fields),
    });
    if (result.user.id !== user.id) throw new Error('Аккаунт изменился');
    setUser((current) => current === user ? { ...user, ...fields, ...result.user } : current);
  }, [user]);

  const signOut = useCallback(async () => {
    cancelRestore();
    if (devModeActive.current) {
      devModeActive.current = false;
      setLocalDevActive(false);
      setDevMode(false);
      return;
    }
    await clearToken();
    setUser(null);
    setStatus('ready');
  }, [cancelRestore]);

  return (
    <AuthContext.Provider value={{
      user, loading: status === 'loading', restoreFailed: status === 'failed',
      retryRestore, signIn, signOut, applyAuth, devMode, startDev, updateProfile,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useSession(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider is missing');
  return value;
}
