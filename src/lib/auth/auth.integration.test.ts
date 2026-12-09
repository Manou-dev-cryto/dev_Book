import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NextRequest } from 'next/server';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const enabled = process.env.RUN_NEON_SECURITY_INTEGRATION === '1';
const databaseUrl =
  process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

if (enabled) {
  if (
    process.env.NEON_BRANCH !== 'devbook-migration' ||
    !databaseUrl ||
    new URL(databaseUrl).pathname !== '/devbook'
  ) {
    throw new Error(
      'Neon integration tests only run against the devbook database on devbook-migration.'
    );
  }
  process.env.DATABASE_URL = databaseUrl;
}

test(
  'Auth.js Drizzle adapter persists, expires, and invalidates database sessions',
  { skip: !enabled },
  async () => {
    if (!databaseUrl) throw new Error('Missing test database URL.');
    const [{ Pool }, { drizzle }, schema, { DrizzleAdapter }] =
      await Promise.all([
        import('@neondatabase/serverless'),
        import('drizzle-orm/neon-serverless'),
        import('../../db/schema.ts'),
        import('@auth/drizzle-adapter'),
      ]);
    const pool = new Pool({ connectionString: databaseUrl, max: 1 });
    const db = drizzle(pool, { schema });
    const adapter = DrizzleAdapter(db, schema.authSchema);
    const sessionToken = crypto.randomUUID();
    const previousSecret = process.env.AUTH_SECRET;
    const previousTrustHost = process.env.AUTH_TRUST_HOST;
    const previousAuthUrl = process.env.AUTH_URL;
    let userId: string | undefined;

    try {
      const user = await adapter.createUser?.({
        id: crypto.randomUUID(),
        name: 'Auth adapter smoke test',
        email: `auth-session-${crypto.randomUUID()}@example.invalid`,
        emailVerified: null,
        image: null,
      });
      assert.ok(user);
      userId = user.id;

      const providerAccountId = crypto.randomUUID();
      await adapter.linkAccount?.({
        userId: user.id,
        type: 'oauth',
        provider: 'google',
        providerAccountId,
      });
      assert.equal(
        (await adapter.getUserByAccount?.({
          provider: 'google',
          providerAccountId,
        }))?.id,
        user.id
      );

      const createdSession = await adapter.createSession?.({
        sessionToken,
        userId: user.id,
        expires: new Date(Date.now() + 60_000),
      });
      assert.ok(createdSession);
      assert.equal(
        (await adapter.getSessionAndUser?.(sessionToken))?.user.id,
        user.id
      );

      process.env.AUTH_SECRET = `${crypto.randomUUID()}${crypto.randomUUID()}`;
      process.env.AUTH_TRUST_HOST = 'true';
      process.env.AUTH_URL = 'http://localhost:3000';
      const { handlers } = await import('../../auth.ts');
      const sessionResponse = await handlers.GET(
        new NextRequest('http://localhost:3000/api/auth/session', {
          headers: { cookie: `authjs.session-token=${sessionToken}` },
        })
      );
      assert.equal(sessionResponse.status, 200);
      assert.equal((await sessionResponse.json()).user.id, user.id);

      await adapter.updateSession?.({
        sessionToken,
        expires: new Date(Date.now() - 1_000),
      });
      const expiredResponse = await handlers.GET(
        new NextRequest('http://localhost:3000/api/auth/session', {
          headers: { cookie: `authjs.session-token=${sessionToken}` },
        })
      );
      assert.equal(await expiredResponse.json(), null);
      assert.equal(await adapter.getSessionAndUser?.(sessionToken), null);

      const logoutToken = crypto.randomUUID();
      await adapter.createSession?.({
        sessionToken: logoutToken,
        userId: user.id,
        expires: new Date(Date.now() + 60_000),
      });
      const csrfResponse = await handlers.GET(
        new NextRequest('http://localhost:3000/api/auth/csrf')
      );
      const { csrfToken } = (await csrfResponse.json()) as {
        csrfToken: string;
      };
      const csrfCookie = csrfResponse.headers
        .get('set-cookie')
        ?.split(';', 1)[0];
      assert.ok(csrfCookie);
      const signOutResponse = await handlers.POST(
        new NextRequest('http://localhost:3000/api/auth/signout', {
          method: 'POST',
          headers: {
            cookie: `${csrfCookie}; authjs.session-token=${logoutToken}`,
            'content-type': 'application/x-www-form-urlencoded',
            origin: 'http://localhost:3000',
          },
          body: new URLSearchParams({
            csrfToken,
            callbackUrl: '/login',
          }),
        })
      );
      assert.equal(signOutResponse.status, 302);
      assert.equal(await adapter.getSessionAndUser?.(logoutToken), null);
    } finally {
      if (previousSecret === undefined) delete process.env.AUTH_SECRET;
      else process.env.AUTH_SECRET = previousSecret;
      if (previousTrustHost === undefined) delete process.env.AUTH_TRUST_HOST;
      else process.env.AUTH_TRUST_HOST = previousTrustHost;
      if (previousAuthUrl === undefined) delete process.env.AUTH_URL;
      else process.env.AUTH_URL = previousAuthUrl;
      if (userId) await adapter.deleteUser?.(userId);
      await pool.end();
    }
  }
);

test(
  'users cannot read or modify another user’s notebooks and pages',
  { skip: !enabled },
  async () => {
    if (!databaseUrl) throw new Error('Missing test database URL.');
    const [{ Pool }, { drizzle }, { eq }, schema, notebooks, pages, resources] =
      await Promise.all([
        import('@neondatabase/serverless'),
        import('drizzle-orm/neon-serverless'),
        import('drizzle-orm'),
        import('../../db/schema.ts'),
        import('../../services/notebooks.ts'),
        import('../../services/pages.ts'),
        import('../../services/resources.ts'),
      ]);
    const pool = new Pool({ connectionString: databaseUrl, max: 2 });
    const db = drizzle(pool, { schema });
    const users = await db
      .insert(schema.users)
      .values(
        [1, 2].map((index) => ({
          name: 'Ownership integration test',
          email: `ownership-${index}-${crypto.randomUUID()}@example.invalid`,
        }))
      )
      .returning({ id: schema.users.id });
    const [ownerId, otherUserId] = users.map((user) => user.id);

    try {
      const notebook = await notebooks.createNotebook(ownerId, {
        title: 'Private notebook',
        description: '',
      });
      const detail = await notebooks.getNotebookById(ownerId, notebook.id);
      assert.equal(detail.id, notebook.id);

      const isNotFound = (error: unknown) =>
        error instanceof Error &&
        'statusCode' in error &&
        error.statusCode === 404;
      await assert.rejects(
        notebooks.getNotebookById(otherUserId, notebook.id),
        isNotFound
      );
      await assert.rejects(
        pages.createPage(otherUserId, notebook.id),
        isNotFound
      );
      await assert.rejects(
        resources.createResource(otherUserId, detail.pages[0].id, {
          title: 'Forbidden resource',
          url: 'https://example.com',
          description: '',
          category: 'Documentation',
          position: 1,
        }),
        isNotFound
      );
      await assert.rejects(
        notebooks.deleteNotebook(otherUserId, notebook.id),
        isNotFound
      );
    } finally {
      for (const { id } of users) {
        await db.delete(schema.users).where(eq(schema.users.id, id));
      }
      await pool.end();
    }
  }
);

test(
  'concurrent resource inserts are constrained to six unique positions',
  { skip: !enabled },
  async () => {
    if (!databaseUrl) throw new Error('Missing test database URL.');
    const [{ Pool }, { drizzle }, { eq, sql }, schema, notebooks, resources] =
      await Promise.all([
        import('@neondatabase/serverless'),
        import('drizzle-orm/neon-serverless'),
        import('drizzle-orm'),
        import('../../db/schema.ts'),
        import('../../services/notebooks.ts'),
        import('../../services/resources.ts'),
      ]);
    const pool = new Pool({ connectionString: databaseUrl, max: 8 });
    const db = drizzle(pool, { schema });
    const [user] = await db
      .insert(schema.users)
      .values({
        name: 'Concurrent resource test',
        email: `resource-race-${crypto.randomUUID()}@example.invalid`,
      })
      .returning({ id: schema.users.id });

    try {
      const notebook = await notebooks.createNotebook(user.id, {
        title: 'Concurrency test',
        description: '',
      });
      const detail = await notebooks.getNotebookById(user.id, notebook.id);
      const pageId = detail.pages[0].id;
      const results = await Promise.allSettled(
        Array.from({ length: 7 }, (_, index) =>
          resources.createResource(user.id, pageId, {
            title: `Resource ${index + 1}`,
            url: 'https://example.com',
            description: '',
            category: 'Documentation',
            position: Math.min(index + 1, 6),
          })
        )
      );

      assert.equal(
        results.filter((result) => result.status === 'fulfilled').length,
        6
      );
      assert.equal(
        results.filter(
          (result) =>
            result.status === 'rejected' &&
            result.reason instanceof Error &&
            'statusCode' in result.reason &&
            result.reason.statusCode === 409
        ).length,
        1
      );
      const [count] = await db
        .select({ value: sql<number>`count(*)::int` })
        .from(schema.resources)
        .where(eq(schema.resources.pageId, pageId));
      assert.equal(count.value, 6);
    } finally {
      await db.delete(schema.users).where(eq(schema.users.id, user.id));
      await pool.end();
    }
  }
);
