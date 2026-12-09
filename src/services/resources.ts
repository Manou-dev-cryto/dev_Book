import 'server-only';
import {
  and,
  count,
  desc,
  eq,
  ilike,
  or,
} from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import {
  favorites,
  notebooks,
  pages,
  resources,
  type ResourceRow,
} from '../db/schema.ts';
import type {
  ResourceCreateInput,
  ResourceItem,
  ResourceUpdateInput,
} from '../types/devbook.ts';
import { ServiceError } from './errors.ts';
import { toResourceItem } from './mappers.ts';

async function findOwnedResource(userId: string, resourceId: string) {
  const db = getDb();
  const [row] = await db
    .select({ resource: resources })
    .from(resources)
    .innerJoin(pages, eq(pages.id, resources.pageId))
    .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
    .where(and(eq(resources.id, resourceId), eq(notebooks.userId, userId)))
    .limit(1);
  if (!row) throw new ServiceError('Ressource introuvable.', 404);
  return row.resource;
}

async function addOrigins(
  rows: Array<{
    resource: ResourceRow;
    pageNumber: number;
    notebookId: string;
    notebookTitle: string;
    isFavorite: boolean;
  }>
): Promise<ResourceItem[]> {
  return rows.map(({ resource, isFavorite, ...origin }) =>
    toResourceItem(resource, isFavorite, origin)
  );
}

export async function createResource(
  userId: string,
  pageId: string,
  input: ResourceCreateInput
): Promise<ResourceItem> {
  // TODO(error-handling): Map Neon query, transaction, and constraint failures to safe domain errors.
  const db = getDb();
  return db.transaction(async (tx) => {
    const [page] = await tx
      .select({ id: pages.id, notebookId: pages.notebookId })
      .from(pages)
      .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
      .where(and(eq(pages.id, pageId), eq(notebooks.userId, userId)))
      .for('update')
      .limit(1);
    if (!page) throw new ServiceError('Feuille introuvable.', 404);

    const [resourceCount] = await tx
      .select({ value: count() })
      .from(resources)
      .where(eq(resources.pageId, pageId));
    if (Number(resourceCount?.value ?? 0) >= 6) {
      throw new ServiceError(
        'Une feuille ne peut contenir que six ressources.',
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
      )
      .limit(1);
    if (occupied) {
      throw new ServiceError(
        `L’emplacement ${input.position} est déjà occupé sur cette feuille.`,
        409
      );
    }

    const [resource] = await tx
      .insert(resources)
      .values({
        pageId,
        title: input.title,
        url: input.url,
        description: input.description,
        imageUrl: input.imageUrl ?? null,
        faviconUrl: input.faviconUrl ?? null,
        category: input.category,
        position: input.position,
      })
      .returning();
    if (!resource) {
      throw new ServiceError('Impossible de créer la ressource.', 500);
    }
    await tx
      .update(notebooks)
      .set({ updatedAt: new Date() })
      .where(eq(notebooks.id, page.notebookId));
    return toResourceItem(resource);
  });
}

export async function getResourcesByPage(
  userId: string,
  pageId: string
): Promise<ResourceItem[]> {
  const db = getDb();
  const pageRows = await db
    .select({ id: pages.id })
    .from(pages)
    .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
    .where(and(eq(pages.id, pageId), eq(notebooks.userId, userId)))
    .limit(1);
  if (!pageRows.length) throw new ServiceError('Feuille introuvable.', 404);

  const rows = await db
    .select({
      resource: resources,
      favoriteResourceId: favorites.resourceId,
    })
    .from(resources)
    .leftJoin(
      favorites,
      and(eq(favorites.resourceId, resources.id), eq(favorites.userId, userId))
    )
    .where(eq(resources.pageId, pageId))
    .orderBy(resources.position);
  return rows.map((row) =>
    toResourceItem(row.resource, row.favoriteResourceId !== null)
  );
}

export async function updateResource(
  userId: string,
  resourceId: string,
  input: ResourceUpdateInput
): Promise<ResourceItem> {
  const db = getDb();
  const owned = await findOwnedResource(userId, resourceId);
  const [resource] = await db
    .update(resources)
    .set({
      title: input.title,
      url: input.url,
      description: input.description,
      category: input.category,
      ...(input.position !== undefined && { position: input.position }),
      ...(input.imageUrl !== undefined && { imageUrl: input.imageUrl }),
      ...(input.faviconUrl !== undefined && { faviconUrl: input.faviconUrl }),
      updatedAt: new Date(),
    })
    .where(eq(resources.id, resourceId))
    .returning();
  if (!resource) throw new ServiceError('Ressource introuvable.', 404);
  const [page] = await db
    .select({ notebookId: pages.notebookId })
    .from(pages)
    .where(eq(pages.id, owned.pageId))
    .limit(1);
  if (page) {
    await db
      .update(notebooks)
      .set({ updatedAt: new Date() })
      .where(eq(notebooks.id, page.notebookId));
  }

  const [favorite] = await db
    .select({ id: favorites.id })
    .from(favorites)
    .where(and(eq(favorites.userId, userId), eq(favorites.resourceId, resourceId)))
    .limit(1);
  return toResourceItem(resource, Boolean(favorite));
}

export async function deleteResource(userId: string, resourceId: string) {
  const db = getDb();
  const owned = await findOwnedResource(userId, resourceId);
  const [deleted] = await db
    .delete(resources)
    .where(eq(resources.id, resourceId))
    .returning({ id: resources.id });
  if (!deleted) throw new ServiceError('Ressource introuvable.', 404);
  const [page] = await db
    .select({ notebookId: pages.notebookId })
    .from(pages)
    .where(eq(pages.id, owned.pageId))
    .limit(1);
  if (page) {
    await db
      .update(notebooks)
      .set({ updatedAt: new Date() })
      .where(eq(notebooks.id, page.notebookId));
  }
  return deleted.id;
}

export async function searchResources(
  userId: string,
  query: string,
  category?: string
): Promise<ResourceItem[]> {
  const db = getDb();
  const escaped = query.trim().replace(/[\\%_]/g, '\\$&');
  const filters = [eq(notebooks.userId, userId)];
  if (category && category !== 'Toutes') {
    filters.push(eq(resources.category, category));
  }
  if (escaped) {
    const pattern = `%${escaped}%`;
    filters.push(
      or(
        ilike(resources.title, pattern),
        ilike(resources.category, pattern),
        ilike(resources.url, pattern),
        ilike(resources.description, pattern)
      )!
    );
  }

  const rows = await db
    .select({
      resource: resources,
      pageNumber: pages.pageNumber,
      notebookId: notebooks.id,
      notebookTitle: notebooks.title,
      favoriteResourceId: favorites.resourceId,
    })
    .from(resources)
    .innerJoin(pages, eq(pages.id, resources.pageId))
    .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
    .leftJoin(
      favorites,
      and(eq(favorites.resourceId, resources.id), eq(favorites.userId, userId))
    )
    .where(and(...filters))
    .orderBy(desc(resources.updatedAt))
    .limit(60);

  return addOrigins(
    rows.map((row) => ({
      ...row,
      isFavorite: row.favoriteResourceId !== null,
    }))
  );
}

export async function getFavorites(userId: string): Promise<ResourceItem[]> {
  const db = getDb();
  const rows = await db
    .select({
      resource: resources,
      pageNumber: pages.pageNumber,
      notebookId: notebooks.id,
      notebookTitle: notebooks.title,
    })
    .from(favorites)
    .innerJoin(resources, eq(resources.id, favorites.resourceId))
    .innerJoin(pages, eq(pages.id, resources.pageId))
    .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
    .where(eq(favorites.userId, userId))
    .orderBy(desc(favorites.createdAt));
  return addOrigins(
    rows.map((row) => ({ ...row, isFavorite: true }))
  );
}

export async function addFavorite(userId: string, resourceId: string) {
  const db = getDb();
  await findOwnedResource(userId, resourceId);
  await db
    .insert(favorites)
    .values({ userId, resourceId })
    .onConflictDoNothing({
      target: [favorites.userId, favorites.resourceId],
    });
}

export async function removeFavorite(userId: string, resourceId: string) {
  const db = getDb();
  await findOwnedResource(userId, resourceId);
  await db
    .delete(favorites)
    .where(
      and(eq(favorites.userId, userId), eq(favorites.resourceId, resourceId))
    );
}

export async function toggleFavorite(userId: string, resourceId: string) {
  const db = getDb();
  await findOwnedResource(userId, resourceId);
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: favorites.id })
      .from(favorites)
      .where(
        and(eq(favorites.userId, userId), eq(favorites.resourceId, resourceId))
      )
      .for('update')
      .limit(1);

    if (existing) {
      await tx.delete(favorites).where(eq(favorites.id, existing.id));
      return false;
    }

    await tx
      .insert(favorites)
      .values({ userId, resourceId })
      .onConflictDoNothing({
        target: [favorites.userId, favorites.resourceId],
      });
    return true;
  });
}
