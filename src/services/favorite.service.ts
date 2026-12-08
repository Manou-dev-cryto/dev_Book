import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/neon.ts';
import {
  favorites,
  notebooks,
  pages,
  resources,
} from '../db/neon-schema.ts';
import { ApiError } from '../lib/api/errors.ts';
import type { ResourceItem } from '../types/devbook.ts';

async function assertResourceOwned(
  userId: string,
  resourceId: number
): Promise<void> {
  const [owned] = await db
    .select({ id: resources.id })
    .from(resources)
    .innerJoin(pages, eq(resources.pageId, pages.id))
    .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
    .where(and(eq(resources.id, resourceId), eq(notebooks.userId, userId)));

  if (!owned) throw new ApiError('Ressource introuvable.', 404);
}

export async function addFavorite(
  userId: string,
  resourceId: number
): Promise<void> {
  await assertResourceOwned(userId, resourceId);
  await db
    .insert(favorites)
    .values({ userId, resourceId })
    .onConflictDoNothing({
      target: [favorites.userId, favorites.resourceId],
    });
}

export async function removeFavorite(
  userId: string,
  resourceId: number
): Promise<void> {
  await assertResourceOwned(userId, resourceId);
  await db
    .delete(favorites)
    .where(
      and(
        eq(favorites.userId, userId),
        eq(favorites.resourceId, resourceId)
      )
    );
}

export async function toggleFavorite(
  userId: string,
  resourceId: number
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [owned] = await tx
      .select({ id: resources.id })
      .from(resources)
      .innerJoin(pages, eq(resources.pageId, pages.id))
      .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
      .where(and(eq(resources.id, resourceId), eq(notebooks.userId, userId)))
      .for('update');

    if (!owned) throw new ApiError('Ressource introuvable.', 404);

    const [existing] = await tx
      .select({ id: favorites.id })
      .from(favorites)
      .where(
        and(
          eq(favorites.userId, userId),
          eq(favorites.resourceId, resourceId)
        )
      );

    if (existing) {
      await tx.delete(favorites).where(eq(favorites.id, existing.id));
      return false;
    }

    await tx.insert(favorites).values({ userId, resourceId });
    return true;
  });
}

export async function getFavorites(userId: string): Promise<ResourceItem[]> {
  const rows = await db
    .select({
      resource: resources,
      pageNumber: pages.pageNumber,
      notebookId: notebooks.id,
      notebookTitle: notebooks.title,
    })
    .from(favorites)
    .innerJoin(resources, eq(favorites.resourceId, resources.id))
    .innerJoin(pages, eq(resources.pageId, pages.id))
    .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
    .where(
      and(
        eq(favorites.userId, userId),
        eq(notebooks.userId, userId)
      )
    )
    .orderBy(desc(favorites.createdAt));

  return rows.map(({ resource, pageNumber, notebookId, notebookTitle }) => ({
    id: resource.id,
    pageId: resource.pageId,
    title: resource.title,
    url: resource.url,
    description: resource.description,
    imageUrl: resource.imageUrl,
    faviconUrl: resource.faviconUrl,
    category: resource.category as ResourceItem['category'],
    position: resource.position,
    isFavorite: true,
    notebookId,
    notebookTitle,
    pageNumber,
    createdAt: resource.createdAt.toISOString(),
    updatedAt: resource.updatedAt.toISOString(),
  }));
}
