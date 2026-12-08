import { NextResponse } from 'next/server';
import { withApiAuth } from '../../../../../lib/api/handler.ts';
import { readJson } from '../../../../../lib/api/errors.ts';
import { parsePositiveId } from '../../../../../lib/utils/ids.ts';
import { createResource } from '../../../../../services/resource.service.ts';
import { resourceCreateSchema } from '../../../../../types/devbook.ts';

type RouteContext = { params: Promise<{ pageId: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  return withApiAuth('Impossible de créer la ressource.', async (userId) => {
    const { pageId } = await params;
    const resource = await createResource(
      userId,
      parsePositiveId(pageId),
      await readJson(request, resourceCreateSchema)
    );
    return NextResponse.json(resource, { status: 201 });
  });
}
