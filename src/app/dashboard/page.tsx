import App from '../../App.tsx';
import { requirePageSession } from '../../lib/auth/require-page-session.ts';

export default async function DashboardPage() {
  await requirePageSession();
  return <App />;
}
