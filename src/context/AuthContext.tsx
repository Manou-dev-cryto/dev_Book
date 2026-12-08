'use client';

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { signIn, signOut, useSession } from 'next-auth/react';
import type { Session } from 'next-auth';

interface AuthContextValue {
  user: Session['user'] | null;
  loading: boolean;
  authError: string | null;
  googleOAuthConfigured: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
  googleOAuthConfigured,
}: {
  children: ReactNode;
  googleOAuthConfigured: boolean;
}) {
  const { data: session, status } = useSession();
  // TODO(error-handling): Model OAuth and session failures as localized, accessible UI states with safe retries.
  const [authError, setAuthError] = useState<string | null>(null);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      loading: status === 'loading',
      authError,
      googleOAuthConfigured,
      login: async () => {
        setAuthError(null);
        if (!googleOAuthConfigured) {
          const error = new Error(
            'La connexion Google nécessite encore la configuration OAuth.'
          );
          setAuthError(error.message);
          throw error;
        }

        try {
          await signIn('google', {
            redirectTo: '/dashboard',
          });
        } catch (error) {
          setAuthError(
            error instanceof Error
              ? error.message
              : 'La connexion Google a échoué. Réessaie.'
          );
          throw error;
        }
      },
      logout: async () => {
        setAuthError(null);
        await signOut({ redirectTo: '/login' });
      },
      clearError: () => setAuthError(null),
    }),
    [authError, googleOAuthConfigured, session?.user, status]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
