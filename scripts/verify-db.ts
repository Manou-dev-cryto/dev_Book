import { Pool } from '@neondatabase/serverless';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL doit être configuré pour vérifier la base.');
}

const requiredTables = [
  'users',
  'accounts',
  'sessions',
  'verification_tokens',
  'auth_rate_limits',
  'notebooks',
  'pages',
  'resources',
  'favorites',
];
const requiredIndexes = [
  'users_email_unique',
  'accounts_provider_account_pk',
  'accounts_user_id_idx',
  'sessions_pkey',
  'sessions_user_id_idx',
  'auth_rate_limits_window_idx',
  'notebooks_user_updated_idx',
  'pages_notebook_page_number_unique',
  'resources_page_idx',
  'resources_page_position_unique',
  'favorites_user_resource_unique',
  'favorites_user_created_idx',
  'favorites_resource_idx',
];
const requiredConstraints = [
  'accounts_user_id_users_id_fk',
  'sessions_user_id_users_id_fk',
  'notebooks_user_id_users_id_fk',
  'pages_notebook_id_notebooks_id_fk',
  'pages_page_number_check',
  'resources_page_id_pages_id_fk',
  'resources_position_check',
  'resources_category_check',
  'favorites_user_id_users_id_fk',
  'favorites_resource_id_resources_id_fk',
];

const pool = new Pool({ connectionString: databaseUrl });

try {
  const { rows: tables } = await pool.query<{ table_name: string }>(
    `select table_name
     from information_schema.tables
     where table_schema = 'public' and table_name = any($1::text[])`,
    [requiredTables]
  );
  const existingTables = new Set(tables.map((row) => row.table_name));
  const missingTables = requiredTables.filter((name) => !existingTables.has(name));
  if (missingTables.length) {
    throw new Error(`Tables manquantes : ${missingTables.join(', ')}`);
  }

  const { rows: indexes } = await pool.query<{ indexname: string }>(
    `select indexname
     from pg_indexes
     where schemaname = 'public' and indexname = any($1::text[])`,
    [requiredIndexes]
  );
  const existingIndexes = new Set(indexes.map((row) => row.indexname));
  const missingIndexes = requiredIndexes.filter(
    (name) => !existingIndexes.has(name)
  );
  if (missingIndexes.length) {
    throw new Error(`Index/contraintes manquants : ${missingIndexes.join(', ')}`);
  }

  const { rows: constraints } = await pool.query<{ conname: string }>(
    `select conname
     from pg_constraint
     where connamespace = 'public'::regnamespace
       and conname = any($1::text[])`,
    [requiredConstraints]
  );
  const existingConstraints = new Set(constraints.map((row) => row.conname));
  const missingConstraints = requiredConstraints.filter(
    (name) => !existingConstraints.has(name)
  );
  if (missingConstraints.length) {
    throw new Error(`Contraintes manquantes : ${missingConstraints.join(', ')}`);
  }

  console.log('Schéma Neon vérifié : tables et index attendus présents.');
} finally {
  await pool.end();
}
