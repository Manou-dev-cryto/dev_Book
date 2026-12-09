# Security review findings

> Archived historical review. The configuration file has been removed from the
> current tree, but these findings still apply to reachable Git history.

**Review date:** 2026-12-08

**Scope:** Tracked Firebase configuration and reachable Git history. Credential
values are intentionally omitted. The review did not verify whether the
identified values are currently active or what restrictions are configured.

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟡 MEDIUM | `firebase-applet-config.json` | 4 | Non-placeholder value matches a Google/Firebase API-key format. It is tracked in Git history; validity and restrictions have not been verified. | 8/10 |
| 2 | ⚪ LOW | `firebase-applet-config.json` | 9 | Non-placeholder value matches a Google OAuth client-ID format. A client ID is not a secret, but committing a real OAuth identifier violates the repository's credential-handling requirement. Its validity has not been verified. | 9/10 |

Both values appear in commits `1614077` (`Add DevBook application`) and
`e18e473` (`Migrate backend to Supabase`). The latter is reachable from the
current GitHub `main` branch.

No values were printed or copied into this report. No credential was revoked,
rotated, or edited, and no Git history was rewritten. Removing the values from
a future working-tree change would not remove them from existing commits.
Verify their status and restrictions in the Google/Firebase consoles and
follow the repository owner's approved credential and history-remediation
process before any further push.
