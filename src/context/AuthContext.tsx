'use client';

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { SessionProvider, signIn, signOut, useSession } from 'next-auth/react';

interface AuthContextValue {
  user: { id: string; email?: string | null; name?: string | null } | null;
  loading: boolean;
  authError: string | null;
  googleOAuthConfigured: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function AuthStateProvider({
  children,
  googleOAuthConfigured,
}: {
  children: ReactNode;
  googleOAuthConfigured: boolean;
}) {
  const { data: session, status } = useSession();
  const [authError, setAuthError] = useState<string | null>(null);

  const login = useCallback(async () => {
    setAuthError(null);
    if (!googleOAuthConfigured) {
      const error = 'La connexion Google n’est pas configurée.';
      setAuthError(error);
      throw new Error(error);
    }
    try {
      await signIn('google', { redirectTo: '/dashboard' });
    } catch (error) {
      setAuthError(
        'La connexion Google est indisponible. Vérifie la configuration OAuth puis réessaie.'
      );
      throw error;
    }
  }, [googleOAuthConfigured]);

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
        googleOAuthConfigured,
        login,
        logout,
        clearError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function AuthProvider({
  children,
  googleOAuthConfigured,
}: {
  children: ReactNode;
  googleOAuthConfigured: boolean;
}) {
  return (
    <SessionProvider>
      <AuthStateProvider googleOAuthConfigured={googleOAuthConfigured}>
        {children}
      </AuthStateProvider>
    </SessionProvider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
