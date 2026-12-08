import { NextResponse } from 'next/server';
import { withApiAuth } from '../../../lib/api/handler.ts';
import { ApiError, readJson } from '../../../lib/api/errors.ts';
import { fetchSafeUrlMetadata } from '../../../server/ssrf.ts';
import { metadataRequestSchema } from '../../../types/devbook.ts';

export const runtime = 'nodejs';

export function POST(request: Request) {
  return withApiAuth('Impossible de récupérer les métadonnées.', async () => {
    const { url } = await readJson(request, metadataRequestSchema);
    try {
      return NextResponse.json(await fetchSafeUrlMetadata(url));
    } catch (error) {
      if (error instanceof Error) throw new ApiError(error.message, 400);
      throw new ApiError('URL non autorisée.', 400);
    }
  });
}
