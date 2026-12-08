import type { Session } from 'next-auth';
import { getServerAuthConfigError } from './config.ts';

export async function getCurrentSession(): Promise<Session | null> {
  if (getServerAuthConfigError()) return null;
  const { auth } = await import('../../auth.ts');
  return auth();
}
