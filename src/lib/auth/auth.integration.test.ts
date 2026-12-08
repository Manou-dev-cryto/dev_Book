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
}

test(
  'Auth.js Drizzle adapter stores and retrieves a database session',
  { skip: !enabled },
  async () => {
    if (!databaseUrl) throw new Error('Missing test database URL.');
    const [{ Pool }, { drizzle }, schema, { DrizzleAdapter }] =
      await Promise.all([
        import('@neondatabase/serverless'),
        import('drizzle-orm/neon-serverless'),
        import('../../db/neon-schema.ts'),
        import('@auth/drizzle-adapter'),
      ]);
    const pool = new Pool({ connectionString: databaseUrl, max: 1 });
    const db = drizzle(pool, { schema });
    const adapter = DrizzleAdapter(db, {
      usersTable: schema.users,
      accountsTable: schema.accounts,
      sessionsTable: schema.sessions,
      verificationTokensTable: schema.verificationTokens,
    });
    let userId: string | undefined;
    const sessionToken = crypto.randomUUID();
    const previousSecret = process.env.AUTH_SECRET;
    const previousTrustHost = process.env.AUTH_TRUST_HOST;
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

      const stored = await adapter.getSessionAndUser?.(sessionToken);
      assert.equal(stored?.user.id, user.id);
      assert.equal(stored?.session.sessionToken, sessionToken);

      process.env.AUTH_SECRET = `${crypto.randomUUID()}${crypto.randomUUID()}`;
      process.env.AUTH_TRUST_HOST = 'true';
      const { handlers } = await import('../../auth.ts');

      const sessionResponse = await handlers.GET(
        new NextRequest('http://localhost:3000/api/auth/session', {
          headers: { cookie: `authjs.session-token=${sessionToken}` },
        })
      );
      assert.equal(sessionResponse.status, 200);
      assert.equal((await sessionResponse.json()).user.id, user.id);

      const expiredSession = await adapter.updateSession?.({
        sessionToken,
        expires: new Date(Date.now() - 1_000),
      });
      assert.ok(expiredSession);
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
      await adapter.deleteSession?.(sessionToken);
      if (userId) await adapter.deleteUser?.(userId);
      await pool.end();
    }
  }
);

test(
  'a user cannot read, add a page to, or delete another user notebook',
  { skip: !enabled },
  async () => {
    if (!databaseUrl) throw new Error('Missing test database URL.');
    const [{ Pool }, { drizzle }, { eq }, schema, notebooks, pages, resources] =
      await Promise.all([
        import('@neondatabase/serverless'),
        import('drizzle-orm/neon-serverless'),
        import('drizzle-orm'),
        import('../../db/neon-schema.ts'),
        import('../../services/notebook.service.ts'),
        import('../../services/page.service.ts'),
        import('../../services/resource.service.ts'),
      ]);
    const pool = new Pool({ connectionString: databaseUrl, max: 2 });
    const db = drizzle(pool, { schema });
    const emails = [1, 2].map(
      () => `ownership-${crypto.randomUUID()}@example.invalid`
    );
    const users = await db
      .insert(schema.users)
      .values(
        emails.map((email) => ({
          name: 'Ownership integration test',
          email,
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
      assert.ok(detail);

      assert.equal(
        await notebooks.getNotebookById(otherUserId, notebook.id),
        null
      );
      assert.equal(await pages.createPage(otherUserId, notebook.id), null);
      await assert.rejects(
        resources.createResource(otherUserId, detail.pages[0].id, {
          title: 'Forbidden resource',
          url: 'https://example.com',
          description: '',
          category: 'Documentation',
          position: 1,
        }),
        (error: unknown) =>
          error instanceof Error && 'status' in error && error.status === 404
      );
      assert.equal(
        await notebooks.deleteNotebook(otherUserId, notebook.id),
        null
      );
    } finally {
      await db
        .delete(schema.users)
        .where(
          eq(
            schema.users.id,
            ownerId
          )
        );
      await db.delete(schema.users).where(eq(schema.users.id, otherUserId));
      await pool.end();
    }
  }
);

test(
  'simultaneous resource creates cannot exceed six positions on a page',
  { skip: !enabled },
  async () => {
    if (!databaseUrl) throw new Error('Missing test database URL.');
    const [{ Pool }, { drizzle }, { eq }, { sql }, schema, notebooks, resources] =
      await Promise.all([
        import('@neondatabase/serverless'),
        import('drizzle-orm/neon-serverless'),
        import('drizzle-orm'),
        import('drizzle-orm'),
        import('../../db/neon-schema.ts'),
        import('../../services/notebook.service.ts'),
        import('../../services/resource.service.ts'),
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
      assert.ok(detail);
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

      assert.equal(results.filter((result) => result.status === 'fulfilled').length, 6);
      assert.equal(
        results.filter(
          (result) =>
            result.status === 'rejected' &&
            result.reason instanceof Error &&
            'status' in result.reason &&
            result.reason.status === 409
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
