import { NextResponse } from 'next/server';
import { withApiAuth } from '../../../../../lib/api/handler.ts';
import { parsePositiveId } from '../../../../../lib/utils/ids.ts';
import { createPage } from '../../../../../services/page.service.ts';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: RouteContext) {
  return withApiAuth('Impossible de créer la feuille.', async (userId) => {
    const { id } = await params;
    const page = await createPage(userId, parsePositiveId(id));
    if (!page) {
      return NextResponse.json({ error: 'Cahier introuvable.' }, { status: 404 });
    }
    return NextResponse.json(page, { status: 201 });
  });
}
