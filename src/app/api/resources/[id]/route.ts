import { NextResponse } from 'next/server';
import { withApiAuth } from '../../../../lib/api/handler.ts';
import { readJson } from '../../../../lib/api/errors.ts';
import { parsePositiveId } from '../../../../lib/utils/ids.ts';
import {
  deleteResource,
  updateResource,
} from '../../../../services/resource.service.ts';
import { resourceUpdateSchema } from '../../../../types/devbook.ts';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  return withApiAuth('Impossible de modifier la ressource.', async (userId) => {
    const { id } = await params;
    const resource = await updateResource(
      userId,
      parsePositiveId(id),
      await readJson(request, resourceUpdateSchema)
    );
    if (!resource) {
      return NextResponse.json(
        { error: 'Ressource introuvable.' },
        { status: 404 }
      );
    }
    return NextResponse.json(resource);
  });
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  return withApiAuth('Impossible de supprimer la ressource.', async (userId) => {
    const { id } = await params;
    const deletedId = await deleteResource(userId, parsePositiveId(id));
    if (deletedId === null) {
      return NextResponse.json(
        { error: 'Ressource introuvable.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ deletedId });
  });
}
