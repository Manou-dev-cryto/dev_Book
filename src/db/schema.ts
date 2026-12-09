import {
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    name: text('name'),
    email: text('email').notNull(),
    emailVerified: timestamp('email_verified', { withTimezone: true }),
    image: text('image'),
    passwordHash: text('password_hash'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex('users_email_unique').on(table.email)]
);

export const accounts = pgTable(
  'accounts',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    provider: text('provider').notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    refresh_token: text('refresh_token'),
    access_token: text('access_token'),
    expires_at: integer('expires_at'),
    token_type: text('token_type'),
    scope: text('scope'),
    id_token: text('id_token'),
    session_state: text('session_state'),
  },
  (table) => [
    primaryKey({
      name: 'accounts_provider_account_pk',
      columns: [table.provider, table.providerAccountId],
    }),
    index('accounts_user_id_idx').on(table.userId),
  ]
);

export const sessions = pgTable(
  'sessions',
  {
    sessionToken: text('session_token').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expires: timestamp('expires', { withTimezone: true }).notNull(),
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)]
);

export const verificationTokens = pgTable(
  'verification_tokens',
  {
    identifier: text('identifier').notNull(),
    token: text('token').notNull(),
    expires: timestamp('expires', { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({
      name: 'verification_tokens_identifier_token_pk',
      columns: [table.identifier, table.token],
    }),
  ]
);

export const authRateLimits = pgTable(
  'auth_rate_limits',
  {
    key: text('key').primaryKey(),
    attempts: integer('attempts').notNull().default(0),
    windowStartedAt: timestamp('window_started_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('auth_rate_limits_window_idx').on(table.windowStartedAt)]
);

export const notebooks = pgTable(
  'notebooks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('notebooks_user_updated_idx').on(table.userId, table.updatedAt),
    check(
      'notebooks_title_length_check',
      sql`char_length(btrim(${table.title})) between 1 and 80`
    ),
    check(
      'notebooks_description_length_check',
      sql`char_length(${table.description}) <= 280`
    ),
  ]
);

export const pages = pgTable(
  'pages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    notebookId: uuid('notebook_id')
      .notNull()
      .references(() => notebooks.id, { onDelete: 'cascade' }),
    pageNumber: integer('page_number').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('pages_notebook_page_number_unique').on(
      table.notebookId,
      table.pageNumber
    ),
    check('pages_page_number_check', sql`${table.pageNumber} >= 1`),
  ]
);

export const resources = pgTable(
  'resources',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    url: text('url').notNull(),
    description: text('description').notNull().default(''),
    imageUrl: text('image_url'),
    faviconUrl: text('favicon_url'),
    category: text('category').notNull(),
    position: integer('position').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('resources_page_position_unique').on(
      table.pageId,
      table.position
    ),
    index('resources_page_idx').on(table.pageId),
    check(
      'resources_title_length_check',
      sql`char_length(btrim(${table.title})) between 1 and 120`
    ),
    check(
      'resources_url_check',
      sql`${table.url} ~* '^https?://[^[:space:]]+$' and char_length(${table.url}) <= 2048`
    ),
    check(
      'resources_description_length_check',
      sql`char_length(${table.description}) <= 320`
    ),
    check(
      'resources_position_check',
      sql`${table.position} between 1 and 6`
    ),
    check(
      'resources_category_check',
      sql`${table.category} in ('Projet', 'Site web', 'Application', 'Outil dev', 'Documentation', 'Autre')`
    ),
  ]
);

export const favorites = pgTable(
  'favorites',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    resourceId: uuid('resource_id')
      .notNull()
      .references(() => resources.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('favorites_user_resource_unique').on(
      table.userId,
      table.resourceId
    ),
    index('favorites_user_created_idx').on(table.userId, table.createdAt),
    index('favorites_resource_idx').on(table.resourceId),
  ]
);

export const authSchema = {
  usersTable: users,
  accountsTable: accounts,
  sessionsTable: sessions,
  verificationTokensTable: verificationTokens,
};

export type UserRow = typeof users.$inferSelect;
export type NotebookRow = typeof notebooks.$inferSelect;
export type PageRow = typeof pages.$inferSelect;
export type ResourceRow = typeof resources.$inferSelect;
