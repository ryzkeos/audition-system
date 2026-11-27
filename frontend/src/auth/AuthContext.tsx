import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from '../api/client';

export interface User {
  id: number;
  email: string;
  role: 'admin' | 'user';
  full_name: string | null;
  avatar_url: string | null;
}

export interface SignupInput {
  email: string;
  password: string;
  confirm_password: string;
  full_name: string;
  phone: string;
  birthdate: string;
  gender: string;
}

type Status = 'loading' | 'ready' | 'error';

interface AuthApi {
  user: User | null;
  status: Status;
  error: string | null;
  retry: () => void;
  login: (email: string, password: string) => Promise<void>;
  signup: (input: SignupInput) => Promise<void>;
  logout: () => Promise<void>;
  update_user: (user: User) => void;
}

const AuthContext = createContext<AuthApi | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setStatus('loading');
    setError(null);
    api<{ user: User | null }>('/auth/me')
      .then((data) => {
        setUser(data.user);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        setError(err instanceof ApiError ? err.message : 'Something Went Wrong');
        setStatus('error');
      });
  }, []);

  useEffect(load, [load]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await api<{ user: User }>('/auth/login', { method: 'POST', body: { email, password } });
    setUser(data.user);
  }, []);

  const signup = useCallback(async (input: SignupInput) => {
    const data = await api<{ user: User }>('/auth/signup', {
      method: 'POST',
      body: { ...input, phone: input.phone.trim() === '' ? null : input.phone },
    });
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    await api<{ ok: boolean }>('/auth/logout', { method: 'POST' });
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, status, error, retry: load, login, signup, logout, update_user: setUser }),
    [user, status, error, load, login, signup, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthApi {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
