# Firebase removal report

## Initial inventory

- `src/lib/firebase.ts` initialized Firebase Authentication in the browser and
  exposed Google sign-in, sign-out, and auth-state helpers. It was not imported
  by the active application.
- `src/lib/firebase-admin.ts` initialized Firebase Admin Authentication. It
  was not imported by the active application.
- `firebase-applet-config.json` contained Firebase project configuration and
  was tracked by Git.
- `package.json` included `firebase` and `firebase-admin`; `bun.lock` included
  their transitive `@firebase/*` packages.
- No active Firestore usage, Firebase deployment configuration, Firestore
  rules/indexes, Firebase workflow, or Firebase environment variable was
  identified.
- A separate Supabase-to-Neon import script was present, but it did not cover
  the historical Firebase/Cloud SQL exports. It has been removed rather than
  presenting Supabase as an application dependency or migration source.

## Removed files and dependencies

Removed from the working tree:

- `firebase-applet-config.json`
- `src/lib/firebase.ts`
- `src/lib/firebase-admin.ts`
- `scripts/migrate-supabase-data.ts`
- The password-auth API routes and password-only validation, hashing, and
  rate-limit helpers/tests

The direct Firebase packages and their transitive lockfile entries have been
removed. `bcryptjs` and `postgres` were only used by the removed password and
Supabase import paths and have also been removed. No dependency was replaced
with another hosted database or authentication service.

## Replacements and retained data structures

- Firebase Google login is replaced by the Google provider in Auth.js.
- Auth.js Drizzle Adapter persists users, Google accounts, and database
  sessions in Neon PostgreSQL.
- Server-side session checks continue to protect private pages and API routes.
- Google account linking by email alone remains disabled.
- Email/password login and registration were removed from the application at
  the owner's request. Existing `password_hash` and `auth_rate_limits` schema
  objects are intentionally retained without a migration, so no database data
  is deleted or modified.

## Remaining references and Git history

Operational Firebase code and configuration are removed. Historical mentions
remain in this report, the architecture/data-status documentation, and the
archived security review in `docs/archive/SECURITY-REVIEW.md`; no operational
Firebase references remain in application code or configuration.

The removed configuration was present in reachable historical Git commits.
Removing it from the current tree does not erase it from those commits. The
historical review found values matching Google/Firebase API-key and OAuth
client-ID formats; whether they are active was not verified. Do not expose
them. Verify and rotate them through the provider console if still valid. No
history rewrite, commit, or push was performed.

## Tests and checks

- `npm run lint`: passed.
- `npm run build`: passed with Next.js 16.5.1.
- `npm run db:check`: passed; this checks migration consistency and does not
  connect to or alter a database.
- `RUN_NEON_SECURITY_INTEGRATION=0 npm run test:security`: 16 passed, 0
  failed, 3 Neon integration tests skipped to avoid unverified database writes.

The local environment has `DATABASE_URL` and `DATABASE_URL_UNPOOLED` set, but
their values were not displayed and no database connection was made. `AUTH_SECRET`,
`AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, and `AUTH_TRUST_HOST` are missing.
`.env.example` documents these variables with empty values. The actual Google
OAuth redirect and account/session flow could not be tested; no credentials
were requested or invented.

The end-to-end notebook, resource, favorites, search, ownership, and API flows
were not exercised against Neon in this run. The existing security tests cover
the corresponding server-side authorization and SSRF checks, while the
database integration cases remain skipped pending confirmation of the
authorized development branch.

## Historical data status and remaining work

No Firebase or Cloud SQL export was available for inspection, and no records
were imported. The existence and contents of remote Firebase users or Cloud
SQL data remain unverified. Preserve all remote services, backups, and exports.
Before migration, obtain approved exports, map users and provider identities
using stable verified identifiers, and test the import on the authorized Neon
development branch. Do not link accounts using email alone or make a
production cutover until the development import is verified.

No database schema migration, production change, or remote deletion was made.
