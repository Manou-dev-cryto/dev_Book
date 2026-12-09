# DevBook architecture

## Application

DevBook is a Next.js App Router application. Next.js serves the interface and
the server-side API; private pages and protected handlers resolve the signed-in
user on the server before accessing user-owned records.

## Authentication

Auth.js v5 is the only authentication system. Google OAuth is configured as the
only provider, with the Drizzle Adapter and database-backed Auth.js sessions.
The adapter persists users, provider accounts, and sessions in Neon through
Drizzle. Account linking by matching an email address is disabled; existing
accounts must be matched using a verified provider identity, not email alone.

The browser receives only the Auth.js session cookie. Google credentials and
`AUTH_SECRET` are server-only. Configure `AUTH_SECRET`, `AUTH_GOOGLE_ID`,
`AUTH_GOOGLE_SECRET`, `AUTH_TRUST_HOST`, `DATABASE_URL`, and
`DATABASE_URL_UNPOOLED` in the local environment or hosting secret manager.

## Persistence

Neon PostgreSQL is the application's only database. Drizzle owns the schema
and migrations; server-side services access it through
`@neondatabase/serverless`. User, notebook, page, resource, and favorite
ownership is checked on the server and constrained by database keys and
indexes.

The former password-login fields and rate-limit table remain in the Drizzle
schema for now to avoid deleting or changing existing database data. They are
not used by the application after the switch to Google-only Auth.js. Removing
them would require a separately reviewed schema migration.

## Data migration status

No historical data import or remote database operation was performed during
the Firebase removal. Inventory and identity mapping for historical exports
must be completed against a development Neon branch before any production
cutover. No Firebase, Cloud SQL, or production resource was deleted or altered.
