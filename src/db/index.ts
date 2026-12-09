import 'server-only';
import { Pool } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import * as schema from './schema.ts';

let pool: Pool | undefined;
let database: ReturnType<typeof createDatabase> | undefined;

function createDatabase(connectionPool: Pool) {
  return drizzle(connectionPool, { schema });
}

export function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

export function getDb() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL doit être configuré côté serveur.');
  }
  if (!pool) pool = new Pool({ connectionString: databaseUrl });
  if (!database) database = createDatabase(pool);
  return database;
}
