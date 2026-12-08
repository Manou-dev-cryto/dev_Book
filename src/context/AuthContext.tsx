'use client';

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { SessionProvider, signIn, signOut, useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';

interface AuthContextValue {
  user: { id: string; email?: string | null; name?: string | null } | null;
  loading: boolean;
  authError: string | null;
  login: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  signUp: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function submitPasswordAuth(
  path: string,
  payload: Record<string, string>
) {
  let response: Response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('Le service de connexion est momentanément indisponible.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'La demande de connexion a échoué.'
    );
  }
}

function AuthStateProvider({ children }: { children: ReactNode }) {
  const { data: session, status, update } = useSession();
  const router = useRouter();
  const [authError, setAuthError] = useState<string | null>(null);

  const login = useCallback(async () => {
    setAuthError(null);
    try {
      await signIn('google', { redirectTo: '/dashboard' });
    } catch (error) {
      setAuthError(
        'La connexion Google est indisponible. Vérifie la configuration OAuth puis réessaie.'
      );
      throw error;
    }
  }, []);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      setAuthError(null);
      try {
        await submitPasswordAuth('/api/password-auth/login', {
          email,
          password,
        });
        await update();
        router.replace('/dashboard');
        router.refresh();
      } catch (error) {
        setAuthError(
          error instanceof Error ? error.message : 'La connexion a échoué.'
        );
        throw error;
      }
    },
    [router, update]
  );

  const signUp = useCallback(
    async (email: string, password: string, displayName: string) => {
      setAuthError(null);
      try {
        await submitPasswordAuth('/api/password-auth/register', {
          email,
          password,
          displayName,
        });
        await update();
        router.replace('/dashboard');
        router.refresh();
      } catch (error) {
        setAuthError(
          error instanceof Error
            ? error.message
            : 'La création du compte a échoué.'
        );
        throw error;
      }
    },
    [router, update]
  );

  const logout = useCallback(async () => {
    setAuthError(null);
    await signOut({ redirectTo: '/login' });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user: session?.user?.id ? session.user : null,
        loading: status === 'loading',
        authError,
        login,
        loginWithEmail,
        signUp,
        logout,
        clearError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <AuthStateProvider>{children}</AuthStateProvider>
    </SessionProvider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
