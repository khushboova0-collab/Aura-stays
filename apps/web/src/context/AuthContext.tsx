import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AuthUser } from '@aura-stays/shared';

const TOKEN_KEY = 'aura_jwt';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  authLoading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (name: string, email: string, password: string, phone?: string) => Promise<AuthUser>;
  loginWithGoogle: () => Promise<AuthUser>;
  updateProfile: (input: { name?: string; phone?: string | null }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.message === 'string') return data.message;
    if (Array.isArray(data?.message) && data.message.length > 0) return String(data.message[0]);
    if (typeof data?.error === 'string') return data.error;
  } catch {
    // Ignore
  }
  return fallback;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  // Restore session from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem(TOKEN_KEY);
    if (!saved) { setAuthLoading(false); return; }
    fetch('/api/auth/me', { headers: { Authorization: `Bearer ${saved}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user) {
          setToken(saved);
          setUser(data.user as AuthUser);
          tokenRef.current = saved;
        } else {
          localStorage.removeItem(TOKEN_KEY);
        }
      })
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setAuthLoading(false));
  }, []);

  const setSession = useCallback((t: string, u: AuthUser) => {
    setToken(t);
    setUser(u);
    tokenRef.current = t;
    localStorage.setItem(TOKEN_KEY, t);
  }, []);

  const clearSession = useCallback(() => {
    setToken(null);
    setUser(null);
    tokenRef.current = null;
    localStorage.removeItem(TOKEN_KEY);
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Sign in failed.'));
      const data = await res.json();
      setSession(data.token, data.user);
      return data.user as AuthUser;
    } finally {
      setAuthLoading(false);
    }
  }, [setSession]);

  const register = useCallback(
    async (name: string, email: string, password: string, phone?: string): Promise<AuthUser> => {
      setAuthLoading(true);
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, password, phone }),
        });
        if (!res.ok) throw new Error(await parseErrorMessage(res, 'Unable to create account.'));
        const data = await res.json();
        setSession(data.token, data.user);
        return data.user as AuthUser;
      } finally {
        setAuthLoading(false);
      }
    },
    [setSession]
  );

  const loginWithGoogle = useCallback((): Promise<AuthUser> => {
    return new Promise<AuthUser>((resolve, reject) => {
      localStorage.removeItem('google-auth-result');

      const popup = window.open(
        '/api/auth/google',
        'google-signin',
        'width=500,height=620,left=200,top=100,resizable=yes,scrollbars=yes'
      );

      if (!popup) {
        reject(new Error('Popup was blocked by your browser. Please allow popups and try again.'));
        return;
      }

      setAuthLoading(true);
      let done = false;

      function cleanup() {
        done = true;
        clearInterval(checkClosed);
        window.removeEventListener('storage', onStorage);
        setAuthLoading(false);
      }

      const onStorage = (event: StorageEvent) => {
        if (event.key !== 'google-auth-result' || !event.newValue) return;
        localStorage.removeItem('google-auth-result');
        try {
          const result = JSON.parse(event.newValue) as { ok: boolean; token?: string; user?: AuthUser; error?: string };
          cleanup();
          if (result.ok && result.token && result.user) {
            setSession(result.token, result.user);
            resolve(result.user);
          } else {
            reject(new Error(result.error ?? 'Google sign-in failed.'));
          }
        } catch {
          cleanup();
          reject(new Error('Google sign-in failed.'));
        }
      };

      // Fallback: detect popup closed without result
      const checkClosed = setInterval(() => {
        if (!popup.closed) return;
        clearInterval(checkClosed);
        // Give storage event 400ms to arrive after popup closes
        setTimeout(() => {
          if (done) return;
          const stored = localStorage.getItem('google-auth-result');
          if (stored) {
            onStorage({ key: 'google-auth-result', newValue: stored } as StorageEvent);
          } else {
            cleanup();
            reject(new Error('Google sign-in popup was closed.'));
          }
        }, 400);
      }, 300);

      window.addEventListener('storage', onStorage);
    });
  }, [setSession]);

  const logout = useCallback(async () => {
    const activeToken = tokenRef.current;
    clearSession();
    if (activeToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${activeToken}` },
        });
      } catch {
        // Ignore
      }
    }
  }, [clearSession]);

  const authFetch = useCallback((input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers ?? {});
    if (tokenRef.current && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${tokenRef.current}`);
    }
    return fetch(input, { ...init, headers });
  }, []);

  const updateProfile = useCallback(
    async (input: { name?: string; phone?: string | null }): Promise<AuthUser> => {
      const res = await authFetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Unable to update profile.'));
      const data = await res.json();
      setUser(data.user as AuthUser);
      return data.user as AuthUser;
    },
    [authFetch]
  );

  return (
    <AuthContext.Provider
      value={{ user, token, authLoading, login, register, loginWithGoogle, updateProfile, logout, authFetch }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
