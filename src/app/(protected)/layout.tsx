import { requirePageSession } from '../../lib/auth/require-page-session.ts';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function ProtectedLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await requirePageSession(redirect);
  return children;
}
