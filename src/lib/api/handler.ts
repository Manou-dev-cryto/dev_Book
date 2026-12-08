import { NextResponse } from 'next/server';
import { apiErrorResponse } from './errors.ts';

type AuthenticatedHandler = (userId: string) => Promise<NextResponse>;
type SessionUserReader = () => Promise<string | null>;

export async function withApiAuth(
  fallback: string,
  handler: AuthenticatedHandler,
  readUserId?: SessionUserReader
): Promise<NextResponse> {
  try {
    const userId = await (readUserId ??
      (async () => {
        const { requireUserId } = await import('../auth/require-user.ts');
        return requireUserId();
      }))();
    if (!userId) {
      return NextResponse.json(
        { error: 'Authentification requise.' },
        { status: 401 }
      );
    }
    return await handler(userId);
  } catch (error) {
    return apiErrorResponse(error, fallback);
  }
}
