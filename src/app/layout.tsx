import type { Metadata, Viewport } from 'next';
import { AuthProvider } from '../context/AuthContext.tsx';
import { getAuthConfiguration } from '../lib/auth/config.ts';
import '../index.css';

export const metadata: Metadata = {
  title: 'DevBook — Tous tes projets. Tous tes liens. Un seul endroit.',
  description:
    'Cahier numérique pour développeurs : organise tes projets, documentations, outils et liens utiles dans des cahiers à feuilleter.',
  openGraph: {
    title: 'DevBook — Cahier numérique pour développeurs',
    description: 'Tous tes projets. Tous tes liens. Un seul endroit.',
    type: 'website',
  },
  twitter: { card: 'summary_large_image' },
  icons: { icon: '/icons/devbook-icon.svg' },
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#3B2820',
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#EFE8DA] text-[#1F1A17] antialiased selection:bg-[#6D28D9]/15 selection:text-[#4C1D95]">
        <AuthProvider
          googleOAuthConfigured={
            getAuthConfiguration().googleOAuthConfigured
          }
        >
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
