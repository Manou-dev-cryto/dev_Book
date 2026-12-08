import { NextResponse } from 'next/server';
import { withApiAuth } from '../../../../lib/api/handler.ts';
import { readJson } from '../../../../lib/api/errors.ts';
import { parsePositiveId } from '../../../../lib/utils/ids.ts';
import {
  deleteNotebook,
  getNotebookById,
  updateNotebook,
} from '../../../../services/notebook.service.ts';
import { notebookInputSchema } from '../../../../types/devbook.ts';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  return withApiAuth('Impossible de charger le cahier.', async (userId) => {
    const { id } = await params;
    const notebook = await getNotebookById(userId, parsePositiveId(id));
    if (!notebook) {
      return NextResponse.json({ error: 'Cahier introuvable.' }, { status: 404 });
    }
    return NextResponse.json(notebook);
  });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  return withApiAuth('Impossible de modifier le cahier.', async (userId) => {
    const { id } = await params;
    const notebook = await updateNotebook(
      userId,
      parsePositiveId(id),
      await readJson(request, notebookInputSchema)
    );
    if (!notebook) {
      return NextResponse.json({ error: 'Cahier introuvable.' }, { status: 404 });
    }
    return NextResponse.json(notebook);
  });
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  return withApiAuth('Impossible de supprimer le cahier.', async (userId) => {
    const { id } = await params;
    const deletedId = await deleteNotebook(userId, parsePositiveId(id));
    if (deletedId === null) {
      return NextResponse.json({ error: 'Cahier introuvable.' }, { status: 404 });
    }
    return NextResponse.json({ deletedId });
  });
}
