import { NextResponse } from 'next/server';
import { withApiAuth } from '../../../lib/api/handler.ts';
import { readJson } from '../../../lib/api/errors.ts';
import {
  createNotebook,
  getNotebooks,
} from '../../../services/notebook.service.ts';
import { notebookInputSchema } from '../../../types/devbook.ts';

export function GET() {
  return withApiAuth('Impossible de charger les cahiers.', async (userId) =>
    NextResponse.json(await getNotebooks(userId))
  );
}

export function POST(request: Request) {
  return withApiAuth('Impossible de créer le cahier.', async (userId) =>
    NextResponse.json(
      await createNotebook(userId, await readJson(request, notebookInputSchema)),
      { status: 201 }
    )
  );
}
