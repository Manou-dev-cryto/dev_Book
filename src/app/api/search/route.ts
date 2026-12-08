import { NextResponse } from 'next/server';
import { withApiAuth } from '../../../lib/api/handler.ts';
import { RESOURCE_CATEGORIES } from '../../../types/devbook.ts';
import { searchResources } from '../../../services/resource.service.ts';

export function GET(request: Request) {
  return withApiAuth('Impossible d’effectuer la recherche.', async (userId) => {
    const url = new URL(request.url);
    const query = url.searchParams.get('q')?.trim() ?? '';
    const category = url.searchParams.get('category')?.trim();

    if (query.length > 200) {
      return NextResponse.json(
        { error: 'La recherche ne peut pas dépasser 200 caractères.' },
        { status: 400 }
      );
    }
    if (
      category &&
      category !== 'Toutes' &&
      !RESOURCE_CATEGORIES.includes(category as (typeof RESOURCE_CATEGORIES)[number])
    ) {
      return NextResponse.json({ error: 'Catégorie invalide.' }, { status: 400 });
    }

    return NextResponse.json(await searchResources(userId, query, category));
  });
}
