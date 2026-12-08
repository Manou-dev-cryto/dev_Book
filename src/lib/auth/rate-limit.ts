import 'server-only';
import { createHmac } from 'node:crypto';
import { eq, lt, sql } from 'drizzle-orm';
import { getDb } from '../../db/index.ts';
import { authRateLimits } from '../../db/schema.ts';
import { ServiceError } from '../../services/errors.ts';

const WINDOW_MS = 15 * 60 * 1000;
const CLEANUP_MS = 24 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 8;

function getBucketKey(email: string, action: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET doit être configuré côté serveur.');
  return createHmac('sha256', secret)
    .update(`${action}:${email}`)
    .digest('hex');
}

export async function registerAuthAttempt(email: string, action: string) {
  const db = getDb();
  const now = new Date();
  const windowStart = new Date(now.getTime() - WINDOW_MS);
  const key = getBucketKey(email, action);
  await db
    .delete(authRateLimits)
    .where(
      lt(
        authRateLimits.windowStartedAt,
        new Date(now.getTime() - CLEANUP_MS)
      )
    );
  const [record] = await db
    .insert(authRateLimits)
    .values({ key, attempts: 1, windowStartedAt: now })
    .onConflictDoUpdate({
      target: authRateLimits.key,
      set: {
        attempts: sql`case when ${authRateLimits.windowStartedAt} <= ${windowStart} then 1 else ${authRateLimits.attempts} + 1 end`,
        windowStartedAt: sql`case when ${authRateLimits.windowStartedAt} <= ${windowStart} then ${now} else ${authRateLimits.windowStartedAt} end`,
      },
    })
    .returning({ attempts: authRateLimits.attempts });

  if ((record?.attempts ?? MAX_ATTEMPTS + 1) > MAX_ATTEMPTS) {
    throw new ServiceError(
      'Trop de tentatives. Réessaie dans quelques minutes.',
      429
    );
  }
}

export async function clearAuthAttempts(email: string, action: string) {
  const db = getDb();
  const key = getBucketKey(email, action);
  await db.delete(authRateLimits).where(eq(authRateLimits.key, key));
}
