import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NextResponse } from 'next/server';
import { withApiAuth } from '../api/handler.ts';
import { getAuthConfiguration } from './config.ts';
import { requirePageSession } from './require-page-session.ts';
import type { Session } from 'next-auth';

class RedirectSignal extends Error {
  constructor(readonly destination: string) {
    super(`Redirect to ${destination}`);
  }
}

test('API handler rejects a missing session before running the handler', async () => {
  let handlerCalled = false;
  const response = await withApiAuth(
    'API failure.',
    async () => {
      handlerCalled = true;
      return NextResponse.json({ ok: true });
    },
    async () => null
  );

  assert.equal(response.status, 401);
  assert.equal(handlerCalled, false);
});

test('API handler passes the authenticated session user to its handler', async () => {
  const response = await withApiAuth(
    'API failure.',
    async (userId) => NextResponse.json({ userId }),
    async () => 'user-123'
  );

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { userId: 'user-123' });
});

test('private page guard redirects unauthenticated users to login', async () => {
  const redirectTo = (destination: string): never => {
    throw new RedirectSignal(destination);
  };

  await assert.rejects(
    requirePageSession(async () => null, redirectTo),
    (error: unknown) =>
      error instanceof RedirectSignal && error.destination === '/login'
  );
});

test('private page guard returns the authenticated session', async () => {
  const session: Session = {
    user: { id: 'user-123', name: 'Test User', email: 'test@example.invalid' },
    expires: new Date(Date.now() + 60_000).toISOString(),
  };

  assert.equal(await requirePageSession(async () => session), session);
});

test('OAuth configuration reports missing variables without exposing values', () => {
  assert.deepEqual(getAuthConfiguration({}), {
    googleOAuthConfigured: false,
    missingVariables: [
      'AUTH_SECRET',
      'AUTH_GOOGLE_ID',
      'AUTH_GOOGLE_SECRET',
    ],
  });

  assert.deepEqual(
    getAuthConfiguration({
      AUTH_SECRET: 'not-a-real-secret',
      AUTH_GOOGLE_ID: 'not-a-real-client-id',
    }),
    {
      googleOAuthConfigured: false,
      missingVariables: ['AUTH_GOOGLE_SECRET'],
    }
  );
});

test('OAuth is enabled only when the secret and both Google credentials exist', () => {
  assert.deepEqual(
    getAuthConfiguration({
      AUTH_SECRET: 'not-a-real-secret',
      AUTH_GOOGLE_ID: 'not-a-real-client-id',
      AUTH_GOOGLE_SECRET: 'not-a-real-client-secret',
    }),
    {
      googleOAuthConfigured: true,
      missingVariables: [],
    }
  );
});
