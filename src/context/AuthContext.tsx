import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { AuthUser } from '../types/stays';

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
    if (Array.isArray(data?.message) && data.message.length > 0) {
      return String(data.message[0]);
    }
    if (typeof data?.error === 'string') return data.error;
  } catch {
    // Ignore parse error
  }
  return fallback;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  // Restore Firebase Google session if present on mount (never stores tokens in localStorage)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser || tokenRef.current) return;
      try {
        const idToken = await firebaseUser.getIdToken();
        const res = await fetch('/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.token && data?.user) {
            setToken(data.token);
            setUser(data.user);
          }
        }
      } catch {
        // Silent fallback when Firebase session cannot sync
      }
    });
    return () => unsubscribe();
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        throw new Error(await parseErrorMessage(res, 'Sign in failed. Please check your credentials.'));
      }
      const data = await res.json();
      setToken(data.token);
      setUser(data.user);
      return data.user as AuthUser;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const register = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      phone?: string
    ): Promise<AuthUser> => {
      setAuthLoading(true);
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, password, phone }),
        });
        if (!res.ok) {
          throw new Error(await parseErrorMessage(res, 'Unable to create account.'));
        }
        const data = await res.json();
        setToken(data.token);
        setUser(data.user);
        return data.user as AuthUser;
      } finally {
        setAuthLoading(false);
      }
    },
    []
  );

  const loginWithGoogle = useCallback(async (): Promise<AuthUser> => {
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ idToken }),
      });
      if (!res.ok) {
        throw new Error(await parseErrorMessage(res, 'Google sign-in failed.'));
      }
      const data = await res.json();
      setToken(data.token);
      setUser(data.user);
      return data.user as AuthUser;
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        throw new Error('Google sign-in popup was closed before completing.');
      }
      if (code === 'auth/popup-blocked') {
        throw new Error('Popup was blocked by your browser. Please allow popups and try again.');
      }
      if (code === 'auth/unauthorized-domain') {
        throw new Error('This preview domain is not yet authorized in Firebase Auth settings.');
      }
      throw err instanceof Error ? err : new Error('Google sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    const activeToken = tokenRef.current;
    setToken(null);
    setUser(null);

    if (activeToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${activeToken}`,
          },
        });
      } catch {
        // Ignore network errors during logout cleanup
      }
    }

    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch {
      // Ignore Firebase sign-out errors
    }
  }, []);

  const authFetch = useCallback((input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers ?? {});
    if (tokenRef.current && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${tokenRef.current}`);
    }
    return fetch(input, {
      ...init,
      headers,
    });
  }, []);

  const updateProfile = useCallback(
    async (input: { name?: string; phone?: string | null }): Promise<AuthUser> => {
      const res = await authFetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        throw new Error(await parseErrorMessage(res, 'Unable to update profile.'));
      }
      const data = await res.json();
      setUser(data.user as AuthUser);
      return data.user as AuthUser;
    },
    [authFetch]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        authLoading,
        login,
        register,
        loginWithGoogle,
        updateProfile,
        logout,
        authFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
