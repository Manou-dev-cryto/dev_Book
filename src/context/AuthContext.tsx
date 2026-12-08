import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '@supabase/supabase-js';
import {
  logoutUser,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  subscribeToAuth,
} from '../lib/supabase/auth.ts';
import { supabase } from '../lib/supabase/client.ts';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  authError: string | null;
  getAccessToken: () => Promise<string>;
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeToAuth((nextUser) => {
      setUser(nextUser);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const getAccessToken = async (): Promise<string> => {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      throw error;
    }
    if (!data.session?.access_token) {
      throw new Error('Utilisateur non connecté.');
    }
    return data.session.access_token;
  };

  const login = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google sign-in error:', err);
      setAuthError(
        'La connexion a été annulée ou n’a pas abouti. Réessaie.'
      );
      throw err;
    }
  };

  const loginWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmail(email, password);
    } catch (err) {
      console.error('Email sign-in error:', err);
      setAuthError('La connexion a échoué. Vérifie tes identifiants.');
      throw err;
    }
  };

  const signUp = async (
    email: string,
    password: string,
    displayName: string
  ) => {
    setAuthError(null);
    try {
      await signUpWithEmail(email, password, displayName);
    } catch (err) {
      console.error('Email sign-up error:', err);
      setAuthError('La création du compte a échoué. Réessaie.');
      throw err;
    }
  };

  const logout = async () => {
    setAuthError(null);
    await logoutUser();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        getAccessToken,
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

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
