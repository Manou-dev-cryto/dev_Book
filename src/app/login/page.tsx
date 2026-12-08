import { LoginScreen } from '../../components/auth/LoginScreen.tsx';
import { getAuthErrorMessage } from '../auth-error.ts';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <LoginScreen mode="login" initialError={getAuthErrorMessage(error)} />
  );
}
