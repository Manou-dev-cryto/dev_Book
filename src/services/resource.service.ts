import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../db/neon.ts';
import {
  favorites,
  notebooks,
  pages,
  resources,
} from '../db/neon-schema.ts';
import { ApiError } from '../lib/api/errors.ts';
import {
  RESOURCE_CATEGORIES,
  resourceCreateSchema,
  resourceUpdateSchema,
} from '../types/devbook.ts';
import type { ResourceItem } from '../types/devbook.ts';
import type { z } from 'zod';

type ResourceInput = z.infer<typeof resourceCreateSchema>;
type ResourceUpdate = z.infer<typeof resourceUpdateSchema>;

function mapResource(
  resource: typeof resources.$inferSelect,
  isFavorite: boolean
): ResourceItem {
  const category = RESOURCE_CATEGORIES.includes(
    resource.category as (typeof RESOURCE_CATEGORIES)[number]
  )
    ? (resource.category as ResourceItem['category'])
    : 'Autre';

  return {
    id: resource.id,
    pageId: resource.pageId,
    title: resource.title,
    url: resource.url,
    description: resource.description,
    imageUrl: resource.imageUrl,
    faviconUrl: resource.faviconUrl,
    category,
    position: resource.position,
    isFavorite,
    createdAt: resource.createdAt.toISOString(),
    updatedAt: resource.updatedAt.toISOString(),
  };
}

export async function getResources(
  userId: string,
  pageId: number
): Promise<ResourceItem[] | null> {
  const [ownedPage] = await db
    .select({ id: pages.id })
    .from(pages)
    .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
    .where(and(eq(pages.id, pageId), eq(notebooks.userId, userId)));

  if (!ownedPage) return null;

  const rows = await db
    .select()
    .from(resources)
    .where(eq(resources.pageId, pageId))
    .orderBy(asc(resources.position));

  if (rows.length === 0) return [];
  const favoriteRows = await db
    .select({ resourceId: favorites.resourceId })
    .from(favorites)
    .where(
      and(
        eq(favorites.userId, userId),
        inArray(
          favorites.resourceId,
          rows.map((resource) => resource.id)
        )
      )
    );
  const favoriteIds = new Set(favoriteRows.map((row) => row.resourceId));
  return rows.map((resource) => mapResource(resource, favoriteIds.has(resource.id)));
}

export async function createResource(
  userId: string,
  pageId: number,
  input: ResourceInput
): Promise<ResourceItem> {
  // TODO(error-handling): Normalize Neon query, transaction, and constraint failures to safe domain errors.
  return db.transaction(async (tx) => {
    const [ownedPage] = await tx
      .select({ id: pages.id, notebookId: notebooks.id })
      .from(pages)
      .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
      .where(and(eq(pages.id, pageId), eq(notebooks.userId, userId)))
      .for('update');

    if (!ownedPage) throw new ApiError('Feuille introuvable.', 404);

    const [count] = await tx
      .select({ value: sql<number>`count(*)::int` })
      .from(resources)
      .where(eq(resources.pageId, pageId));

    if (count.value >= 6) {
      throw new ApiError(
        'Cette feuille contient déjà le maximum de 6 ressources.',
        409
      );
    }

    const [occupied] = await tx
      .select({ id: resources.id })
      .from(resources)
      .where(
        and(
          eq(resources.pageId, pageId),
          eq(resources.position, input.position)
        )
      );

    if (occupied) {
      throw new ApiError(
        `L’emplacement ${input.position} est déjà occupé sur cette feuille.`,
        409
      );
    }

    const [created] = await tx
      .insert(resources)
      .values({
        pageId,
        title: input.title,
        url: input.url,
        description: input.description,
        category: input.category,
        position: input.position,
        imageUrl: input.imageUrl ?? null,
        faviconUrl: input.faviconUrl ?? null,
      })
      .returning();

    await tx
      .update(notebooks)
      .set({ updatedAt: new Date() })
      .where(eq(notebooks.id, ownedPage.notebookId));

    return mapResource(created, false);
  });
}

export async function updateResource(
  userId: string,
  resourceId: number,
  input: ResourceUpdate
): Promise<ResourceItem | null> {
  return db.transaction(async (tx) => {
    const [owned] = await tx
      .select({ resource: resources, notebookId: notebooks.id })
      .from(resources)
      .innerJoin(pages, eq(resources.pageId, pages.id))
      .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
      .where(and(eq(resources.id, resourceId), eq(notebooks.userId, userId)))
      .for('update');

    if (!owned) return null;

    const targetPosition = input.position ?? owned.resource.position;
    if (targetPosition !== owned.resource.position) {
      const [conflict] = await tx
        .select({ id: resources.id })
        .from(resources)
        .where(
          and(
            eq(resources.pageId, owned.resource.pageId),
            eq(resources.position, targetPosition)
          )
        );
      if (conflict) {
        throw new ApiError(
          `L’emplacement ${targetPosition} est déjà occupé sur cette feuille.`,
          409
        );
      }
    }

    const [updated] = await tx
      .update(resources)
      .set({
        title: input.title,
        url: input.url,
        description: input.description,
        category: input.category,
        position: targetPosition,
        imageUrl:
          input.imageUrl !== undefined
            ? input.imageUrl
            : owned.resource.imageUrl,
        faviconUrl:
          input.faviconUrl !== undefined
            ? input.faviconUrl
            : owned.resource.faviconUrl,
        updatedAt: new Date(),
      })
      .where(eq(resources.id, resourceId))
      .returning();

    await tx
      .update(notebooks)
      .set({ updatedAt: new Date() })
      .where(eq(notebooks.id, owned.notebookId));

    const [favorite] = await tx
      .select({ id: favorites.id })
      .from(favorites)
      .where(
        and(
          eq(favorites.userId, userId),
          eq(favorites.resourceId, resourceId)
        )
      );

    return mapResource(updated, Boolean(favorite));
  });
}

export async function deleteResource(
  userId: string,
  resourceId: number
): Promise<number | null> {
  return db.transaction(async (tx) => {
    const [owned] = await tx
      .select({ id: resources.id, notebookId: notebooks.id })
      .from(resources)
      .innerJoin(pages, eq(resources.pageId, pages.id))
      .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
      .where(and(eq(resources.id, resourceId), eq(notebooks.userId, userId)));

    if (!owned) return null;

    await tx.delete(resources).where(eq(resources.id, owned.id));
    await tx
      .update(notebooks)
      .set({ updatedAt: new Date() })
      .where(eq(notebooks.id, owned.notebookId));
    return owned.id;
  });
}

export async function searchResources(
  userId: string,
  query: string,
  category?: string
): Promise<ResourceItem[]> {
  const conditions = [eq(notebooks.userId, userId)];
  if (query.trim()) {
    const pattern = `%${query.trim()}%`;
    const match = or(
      ilike(resources.title, pattern),
      ilike(resources.category, pattern),
      ilike(resources.url, pattern),
      ilike(resources.description, pattern)
    );
    if (match) conditions.push(match);
  }
  if (category && category !== 'Toutes') {
    conditions.push(eq(resources.category, category));
  }

  const rows = await db
    .select({
      resource: resources,
      pageNumber: pages.pageNumber,
      notebookId: notebooks.id,
      notebookTitle: notebooks.title,
    })
    .from(resources)
    .innerJoin(pages, eq(resources.pageId, pages.id))
    .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
    .where(and(...conditions))
    .orderBy(desc(resources.updatedAt))
    .limit(60);

  if (rows.length === 0) return [];
  const resourceIds = rows.map((row) => row.resource.id);
  const favoriteRows = await db
    .select({ resourceId: favorites.resourceId })
    .from(favorites)
    .where(
      and(
        eq(favorites.userId, userId),
        inArray(favorites.resourceId, resourceIds)
      )
    );
  const favoriteIds = new Set(favoriteRows.map((row) => row.resourceId));

  return rows.map((row) => ({
    ...mapResource(row.resource, favoriteIds.has(row.resource.id)),
    notebookId: row.notebookId,
    notebookTitle: row.notebookTitle,
    pageNumber: row.pageNumber,
  }));
}
