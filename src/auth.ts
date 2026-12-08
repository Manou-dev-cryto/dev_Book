import { DrizzleAdapter } from '@auth/drizzle-adapter';
import NextAuth, { type NextAuthConfig } from 'next-auth';
import Google from 'next-auth/providers/google';
import { db } from './db/neon.ts';
import {
  accounts,
  sessions,
  users,
  verificationTokens,
} from './db/neon-schema.ts';
import { getAuthConfiguration } from './lib/auth/config.ts';

const authConfiguration = getAuthConfiguration();
export const googleOAuthConfigured =
  authConfiguration.googleOAuthConfigured;

const providers: NextAuthConfig['providers'] = googleOAuthConfigured
  ? [
      Google({
        clientId: process.env.AUTH_GOOGLE_ID!,
        clientSecret: process.env.AUTH_GOOGLE_SECRET!,
        allowDangerousEmailAccountLinking: false,
      }),
    ]
  : [];

export const { handlers, auth, signIn, signOut } = NextAuth({
  // TODO(error-handling): Centralize safe Auth.js provider, callback, and session errors with recovery guidance.
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  providers,
  secret: process.env.AUTH_SECRET,
  session: { strategy: 'database' },
  pages: { signIn: '/login' },
  callbacks: {
    session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
      }
      return session;
    },
  },
});
