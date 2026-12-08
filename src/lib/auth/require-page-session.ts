import { redirect } from 'next/navigation';
import type { Session } from 'next-auth';

type SessionReader = () => Promise<Session | null>;
type RedirectTo = (destination: string) => never;

export async function requirePageSession(
  readSession?: SessionReader,
  redirectTo: RedirectTo = redirect
): Promise<Session> {
  const session = readSession
    ? await readSession()
    : await (await import('../../auth.ts')).auth();
  if (!session?.user?.id) redirectTo('/login');
  return session;
}
