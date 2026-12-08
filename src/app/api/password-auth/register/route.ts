import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { getDb } from '../../../../db/index.ts';
import { sessions, users } from '../../../../db/schema.ts';
import { hashPassword } from '../../../../lib/auth/password.ts';
import { registerAuthAttempt } from '../../../../lib/auth/rate-limit.ts';
import { passwordRegistrationSchema } from '../../../../types/auth.ts';
import { ServiceError, isPostgresError } from '../../../../services/errors.ts';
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
    const parsed = passwordRegistrationSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? 'Inscription invalide.' },
        { status: 400 }
      );
    }

    await registerAuthAttempt(parsed.data.email, 'register');
    const passwordHash = await hashPassword(parsed.data.password);
    const sessionToken = randomBytes(32).toString('base64url');
    const expires = new Date(Date.now() + SESSION_MAX_AGE * 1000);
    await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(users)
        .values({
          email: parsed.data.email,
          name: parsed.data.displayName,
          passwordHash,
        })
        .returning({ id: users.id });
      if (!created) throw new ServiceError('Impossible de créer le compte.', 500);
      await tx.insert(sessions).values({
        sessionToken,
        userId: created.id,
        expires,
      });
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
    return Response.json({ success: true }, { status: 201 });
  } catch (error) {
    if (error instanceof ServiceError) {
      return Response.json({ error: error.message }, { status: error.statusCode });
    }
    if (isPostgresError(error) && error.code === '23505') {
      return Response.json(
        { error: 'Un compte existe déjà pour cette adresse e-mail.' },
        { status: 409 }
      );
    }
    console.error('Password registration failed:', error);
    return Response.json(
      { error: 'Impossible de créer le compte pour le moment.' },
      { status: 500 }
    );
  }
}
