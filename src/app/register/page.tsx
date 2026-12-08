import { LoginScreen } from '../../components/auth/LoginScreen.tsx';
import { getAuthErrorMessage } from '../auth-error.ts';

export const dynamic = 'force-dynamic';

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return <LoginScreen mode="register" initialError={getAuthErrorMessage(error)} />;
}
