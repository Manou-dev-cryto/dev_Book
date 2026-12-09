import 'server-only';
import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';
import { DrizzleAdapter } from '@auth/drizzle-adapter';
import { getDb } from './db/index.ts';
import { authSchema } from './db/schema.ts';
import { getAuthConfiguration } from './lib/auth/config.ts';

const { googleOAuthConfigured } = getAuthConfiguration();

export const { handlers, auth, signIn, signOut } = NextAuth({
  // TODO(error-handling): Centralize safe Auth.js provider, callback, and session errors with recovery guidance.
  adapter: DrizzleAdapter(getDb(), authSchema),
  providers: googleOAuthConfigured
    ? [
        Google({
          clientId: process.env.AUTH_GOOGLE_ID!,
          clientSecret: process.env.AUTH_GOOGLE_SECRET!,
          allowDangerousEmailAccountLinking: false,
        }),
      ]
    : [],
  session: {
    strategy: 'database',
    maxAge: 30 * 24 * 60 * 60,
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  callbacks: {
    async session({ session, user }) {
      if (session.user) session.user.id = user.id;
      return session;
    },
    async redirect({ url, baseUrl }) {
      try {
        const target = new URL(url, baseUrl);
        return target.origin === new URL(baseUrl).origin
          ? target.toString()
          : baseUrl;
      } catch {
        return baseUrl;
      }
    },
  },
});
