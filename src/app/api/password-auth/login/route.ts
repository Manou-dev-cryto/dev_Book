import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { eq } from 'drizzle-orm';
import { getDb } from '../../../../db/index.ts';
import { sessions, users } from '../../../../db/schema.ts';
import { hashPassword, verifyPassword } from '../../../../lib/auth/password.ts';
import {
  clearAuthAttempts,
  registerAuthAttempt,
} from '../../../../lib/auth/rate-limit.ts';
import { passwordLoginSchema } from '../../../../types/auth.ts';
import { ServiceError } from '../../../../services/errors.ts';
import { isSameOriginRequest } from '../../../../lib/auth/origin.ts';
import { getServerAuthConfigError } from '../../../../lib/auth/config.ts';

const SESSION_MAX_AGE = 30 * 24 * 60 * 60;

function checkOrigin(request: Request) {
  if (!isSameOriginRequest(request)) {
    throw new ServiceError('Origine de requête invalide.', 403);
  }
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const configError = getServerAuthConfigError();
    if (configError) {
      return Response.json({ error: configError }, { status: 503 });
    }
    const db = getDb();
    const body = await request.json().catch(() => null);
    const parsed = passwordLoginSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? 'Identifiants invalides.' },
        { status: 400 }
      );
    }

    await registerAuthAttempt(parsed.data.email, 'login');
    const [user] = await db
      .select({
        id: users.id,
        passwordHash: users.passwordHash,
      })
      .from(users)
      .where(eq(users.email, parsed.data.email))
      .limit(1);
    const valid =
      user?.passwordHash &&
      (await verifyPassword(parsed.data.password, user.passwordHash));
    if (!user || !valid) {
      return Response.json(
        { error: 'Adresse e-mail ou mot de passe incorrect.' },
        { status: 401 }
      );
    }
    await clearAuthAttempts(parsed.data.email, 'login');
    if (user.passwordHash.startsWith('bcrypt$')) {
      await db
        .update(users)
        .set({ passwordHash: await hashPassword(parsed.data.password) })
        .where(eq(users.id, user.id));
    }

    const sessionToken = randomBytes(32).toString('base64url');
    const expires = new Date(Date.now() + SESSION_MAX_AGE * 1000);
    await db.insert(sessions).values({
      sessionToken,
      userId: user.id,
      expires,
    });
    const secure = process.env.NODE_ENV === 'production';
    const cookieStore = await cookies();
    cookieStore.set(
      `${secure ? '__Secure-' : ''}authjs.session-token`,
      sessionToken,
      {
        httpOnly: true,
        sameSite: 'lax',
        secure,
        path: '/',
        expires,
      }
    );
    return Response.json({ success: true });
  } catch (error) {
    if (error instanceof ServiceError) {
      return Response.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Password sign-in failed:', error);
    return Response.json(
      { error: 'La connexion est momentanément indisponible.' },
      { status: 500 }
    );
  }
}
