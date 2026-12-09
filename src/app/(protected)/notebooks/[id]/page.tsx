import App from '../../../../App.tsx';

export default async function NotebookPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <App initialRoute="notebook" initialNotebookId={id} />;
}
