import { Pool } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import * as schema from './neon-schema.ts';

declare global {
  var devbookNeonPool: Pool | undefined;
}

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL must be set for server-side database access.');
}

const pool =
  globalThis.devbookNeonPool ??
  new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 10_000,
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis.devbookNeonPool = pool;
}

export const db = drizzle(pool, { schema });
