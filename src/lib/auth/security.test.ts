import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Session } from 'next-auth';
import { getAuthConfiguration, getServerAuthConfigError } from './config.ts';
import { requirePageSession } from './require-page-session.ts';
import { getCurrentUserId } from './session.ts';

class RedirectSignal extends Error {
  constructor(readonly destination: string) {
    super(`Redirect to ${destination}`);
  }
}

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
      AUTH_SECRET: 'example-secret',
      AUTH_GOOGLE_ID: 'example-client-id',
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
      AUTH_SECRET: 'example-secret',
      AUTH_GOOGLE_ID: 'example-client-id',
      AUTH_GOOGLE_SECRET: 'example-client-secret',
    }),
    {
      googleOAuthConfigured: true,
      missingVariables: [],
    }
  );
});

test('server auth configuration errors do not reveal secret values', () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  const previousSecret = process.env.AUTH_SECRET;
  try {
    delete process.env.DATABASE_URL;
    delete process.env.AUTH_SECRET;
    assert.match(getServerAuthConfigError() ?? '', /DATABASE_URL/);

    process.env.DATABASE_URL = 'example-database-url';
    process.env.AUTH_SECRET = 'example-secret';
    assert.equal(getServerAuthConfigError(), null);
    assert.doesNotMatch(
      getServerAuthConfigError() ?? '',
      /example-database-url|example-secret/
    );
  } finally {
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    if (previousSecret === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = previousSecret;
  }
});

test('API user lookup denies a missing session and returns the session owner', async () => {
  assert.equal(await getCurrentUserId(async () => null), null);

  const session: Session = {
    user: { id: 'user-123', name: 'Test User', email: 'test@example.invalid' },
    expires: new Date(Date.now() + 60_000).toISOString(),
  };
  assert.equal(
    await getCurrentUserId(async () => session),
    'user-123'
  );
});

test('private page guard redirects unauthenticated users to login', async () => {
  await assert.rejects(
    requirePageSession(
      (destination) => {
        throw new RedirectSignal(destination);
      },
      async () => null
    ),
    (error: unknown) =>
      error instanceof RedirectSignal && error.destination === '/login'
  );
});

test('private page guard returns an authenticated session', async () => {
  const session: Session = {
    user: { id: 'user-123', name: 'Test User', email: 'test@example.invalid' },
    expires: new Date(Date.now() + 60_000).toISOString(),
  };
  assert.equal(
    await requirePageSession(
      () => {
        throw new RedirectSignal('unexpected redirect');
      },
      async () => session
    ),
    session
  );
});
