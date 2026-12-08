import { NextResponse } from 'next/server';
import { withApiAuth } from '../../../../lib/api/handler.ts';
import { parsePositiveId } from '../../../../lib/utils/ids.ts';
import { deletePage } from '../../../../services/page.service.ts';

type RouteContext = { params: Promise<{ pageId: string }> };

export async function DELETE(_request: Request, { params }: RouteContext) {
  return withApiAuth('Impossible de supprimer la feuille.', async (userId) => {
    const { pageId } = await params;
    const deletedId = await deletePage(userId, parsePositiveId(pageId));
    if (deletedId === null) {
      return NextResponse.json({ error: 'Feuille introuvable.' }, { status: 404 });
    }
    return NextResponse.json({ deletedId });
  });
}
