import type { Session } from 'next-auth';
import { getCurrentSession } from './session.ts';

export async function requirePageSession(
  redirectTo: (destination: string) => never,
  getSession: () => Promise<Session | null> = getCurrentSession
): Promise<Session> {
  const session = await getSession();
  if (!session?.user?.id) redirectTo('/login');
  return session;
}
