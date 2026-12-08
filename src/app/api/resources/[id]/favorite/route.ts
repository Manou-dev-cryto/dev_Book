import { NextResponse } from 'next/server';
import { withApiAuth } from '../../../../../lib/api/handler.ts';
import { parsePositiveId } from '../../../../../lib/utils/ids.ts';
import { toggleFavorite } from '../../../../../services/favorite.service.ts';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: RouteContext) {
  return withApiAuth('Impossible de modifier le favori.', async (userId) => {
    const { id } = await params;
    const isFavorite = await toggleFavorite(userId, parsePositiveId(id));
    return NextResponse.json({ isFavorite });
  });
}
