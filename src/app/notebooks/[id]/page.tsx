import { notFound } from 'next/navigation';
import App from '../../../App.tsx';
import { requirePageSession } from '../../../lib/auth/require-page-session.ts';

export default async function NotebookPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageSession();
  const { id } = await params;
  const notebookId = Number(id);
  if (!Number.isSafeInteger(notebookId) || notebookId <= 0) {
    notFound();
  }
  return <App initialNotebookId={notebookId} />;
}
