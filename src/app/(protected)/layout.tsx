import { getCurrentSession } from '../../lib/auth/session.ts';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function ProtectedLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getCurrentSession();
  if (!session?.user?.id) redirect('/login');
  return children;
}
