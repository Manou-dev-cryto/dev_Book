import { NextResponse } from 'next/server';
import { withApiAuth } from '../../../lib/api/handler.ts';
import { getFavorites } from '../../../services/favorite.service.ts';

export function GET() {
  return withApiAuth('Impossible de charger les favoris.', async (userId) =>
    NextResponse.json(await getFavorites(userId))
  );
}
