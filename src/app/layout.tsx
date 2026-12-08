import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Providers } from './providers.tsx';
import { getAuthConfiguration } from '../lib/auth/config.ts';
import '../index.css';

export const metadata: Metadata = {
  title: 'DevBook — ton carnet de développeur',
  description:
    'Centralise et organise tes projets, documentations et outils dans des cahiers numériques.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const { googleOAuthConfigured } = getAuthConfiguration();

  return (
    <html lang="fr">
      <body>
        <Providers googleOAuthConfigured={googleOAuthConfigured}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
