'use client';

import { SessionProvider } from 'next-auth/react';
import type { ReactNode } from 'react';
import { AuthProvider } from '../context/AuthContext.tsx';

export function Providers({
  children,
  googleOAuthConfigured,
}: {
  children: ReactNode;
  googleOAuthConfigured: boolean;
}) {
  return (
    <SessionProvider>
      <AuthProvider googleOAuthConfigured={googleOAuthConfigured}>
        {children}
      </AuthProvider>
    </SessionProvider>
  );
}
