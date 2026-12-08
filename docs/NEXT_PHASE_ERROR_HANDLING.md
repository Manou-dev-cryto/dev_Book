# Next phase: centralized error handling

> This document is a technical roadmap. Centralized error handling is not yet
> implemented; the existing helpers and fallbacks remain in place.

## 1. Why centralization is needed

Errors currently cross Auth.js, Route Handlers, Neon/Drizzle services, the URL
metadata fetcher, and client components. Each boundary handles only part of the
problem. A shared policy is needed to keep HTTP statuses consistent, give users
actionable messages, support safe diagnostics, and define when retrying is
appropriate without leaking implementation details.

## 2. Errors identified today

- **Auth.js:** Interactive sign-in catches errors in the client context, but
  callback and session failures do not yet have a shared safe mapping. Logout
  errors are not mapped to a dedicated user state.
- **API:** `ApiError` and `readJson` already handle expected errors and invalid
  JSON. Unknown errors return a route-specific fallback, while the current
  `console.error` logs the raw error object; database details may be sensitive.
  Validation and not-found responses are not represented by one stable error
  code format.
- **Neon/Drizzle services:** Expected ownership, capacity, and position errors
  are mapped in selected operations. Connection, transaction, and database
  constraint failures can otherwise bubble up to a generic API response.
- **URL previews:** Unsafe destinations are rejected, and network, timeout,
  redirect, and non-HTML outcomes generally fall back to manual entry. These
  cases are not consistently classified for diagnostics or retry decisions.
- **Interface:** Login has a loading state and an inline error area. Other API
  failures depend on the caller, and there is no shared policy for retryable
  failures or session-expiration messaging.

## 3. Areas to cover

- `src/auth.ts` and `src/context/AuthContext.tsx`: provider, callback, session,
  and sign-out errors.
- `src/lib/api/errors.ts`, `src/lib/api/handler.ts`, and
  `src/app/api/**/route.ts`: validation, authorization, domain errors, and
  unexpected Route Handler failures.
- `src/services/*.service.ts` and `src/db/neon.ts`: query, constraint, and
  transaction failures.
- `src/server/ssrf.ts` and `src/app/api/metadata/route.ts`: URL validation,
  DNS, connection, timeout, redirect, response-size, and content-type errors.
- `src/services/api.ts` and the UI components: transport errors, user messages,
  loading states, and retry affordances.

## 4. Future handling strategy

1. Define a typed application error with a stable code, safe public message,
   HTTP status, retryability, and an internal cause.
2. Map known validation, authorization, not-found, conflict, rate-limit, and
   service failures at their boundaries. Keep unknown failures as generic 500
   responses.
3. Use one API response shape for errors, for example `{ error: { code,
   message, requestId } }`, while preserving existing endpoint semantics during
   a deliberate compatibility change.
4. Add request-scoped correlation IDs and structured, redacted server logging.
   Log an unexpected failure once at the boundary rather than at every layer.
5. Normalize Neon SQLSTATE/constraint failures to domain errors without
   returning SQL, table names, connection details, or raw driver messages.
6. Map known Auth.js callback and session failures to localized messages while
   keeping tokens and OAuth state server-only.
7. Preserve safe URL-preview fallbacks. Classify DNS, timeout, redirect-limit,
   response-size, and invalid-content failures without logging full URLs or
   response bodies.
8. Give the client stable error codes and retry hints; retry only safe,
   idempotent operations, with bounded backoff where appropriate.

## 5. Safe technical logging

Log only what is needed to diagnose an operation: request/correlation ID,
route and method, status, duration, operation category, error class, and a
sanitized database SQLSTATE or provider error code when available.

Never log request bodies, notebook/resource contents, raw URLs with query
strings, email addresses unless strictly justified, cookies, session IDs,
CSRF values, OAuth authorization codes, access/refresh/ID tokens, secrets, or
database connection strings. Do not send raw database or Auth.js exceptions to
the browser.

## 6. User-facing messages

Use concise French messages that explain the next safe action, for example:

- « La connexion a échoué. Réessaie. »
- « Ta session a expiré. Reconnecte-toi pour continuer. »
- « Cette feuille contient déjà six ressources. »
- « Cette adresse ne peut pas être récupérée automatiquement. Tu peux saisir
  les informations manuellement. »
- « Une erreur est survenue. Réessaie dans quelques instants. »

Keep technical diagnostics in server logs; do not expose SQL, stack traces,
provider responses, or internal network details in UI messages.

## 7. Tests to add

- Unit tests for error-code/status mapping, unknown-error fallbacks, and
  redaction of secrets and personal data.
- Route Handler tests for malformed JSON, schema validation, unauthenticated
  requests, ownership failures, conflicts, and unexpected errors.
- Neon integration tests for unique/check constraints, transaction rollback,
  connection failures, and retry-safe behavior on the isolated development
  branch only.
- Auth.js tests for provider misconfiguration, OAuth callback errors, expired
  sessions, invalidated sessions, and redacted logs.
- URL-preview tests for DNS failure/rebinding, timeouts, redirect limits,
  oversized responses, invalid content types, and safe fallback messages.
- Client tests for accessible error announcements, loading/disabled states,
  retry actions, and session-expiration recovery.

## 8. Implementation priorities

1. **P0 — prevent information leaks:** stop logging raw unknown errors and
   guarantee sanitized 500 responses.
2. **P1 — stable backend semantics:** introduce error codes and mappings for
   API validation/auth, Neon constraints/transactions, and Auth.js failures.
3. **P2 — reliable recovery:** add bounded retries only where safe, and make
   URL-preview failures consistently actionable.
4. **P3 — consistent interface and observability:** shared accessible error
   states, correlation IDs, dashboards/alerts, and regression coverage.
