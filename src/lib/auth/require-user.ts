import 'server-only';
import { auth } from '../../auth.ts';

export async function requireUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}
