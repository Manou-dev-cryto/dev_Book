import 'server-only';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { favorites, notebooks, pages, resources } from '../db/schema.ts';
import { ServiceError } from './errors.ts';
import { toPageDetail, toResourceItem } from './mappers.ts';

export async function createPage(userId: string, notebookId: string) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [notebook] = await tx
      .select({ id: notebooks.id })
      .from(notebooks)
      .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)))
      .for('update')
      .limit(1);
    if (!notebook) throw new ServiceError('Cahier introuvable.', 404);

    const [maximum] = await tx
      .select({ pageNumber: sql<number>`coalesce(max(${pages.pageNumber}), 0)` })
      .from(pages)
      .where(eq(pages.notebookId, notebookId));
    const [page] = await tx
      .insert(pages)
      .values({
        notebookId,
        pageNumber: Number(maximum?.pageNumber ?? 0) + 1,
      })
      .returning();
    if (!page) throw new ServiceError('Impossible de créer la feuille.', 500);
    await tx
      .update(notebooks)
      .set({ updatedAt: new Date() })
      .where(eq(notebooks.id, notebookId));
    return toPageDetail(page);
  });
}

export async function getPagesByNotebook(
  userId: string,
  notebookId: string
) {
  const db = getDb();
  const owned = await db
    .select({ id: notebooks.id })
    .from(notebooks)
    .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)))
    .limit(1);
  if (!owned.length) throw new ServiceError('Cahier introuvable.', 404);

  const pageRows = await db
    .select()
    .from(pages)
    .where(eq(pages.notebookId, notebookId))
    .orderBy(pages.pageNumber);
  if (!pageRows.length) return [];

  const resourceRows = await db
    .select({
      resource: resources,
      favoriteResourceId: favorites.resourceId,
    })
    .from(resources)
    .leftJoin(
      favorites,
      and(eq(favorites.resourceId, resources.id), eq(favorites.userId, userId))
    )
    .where(inArray(resources.pageId, pageRows.map((page) => page.id)))
    .orderBy(resources.position);

  const resourcesByPage = new Map<string, ReturnType<typeof toResourceItem>[]>();
  for (const row of resourceRows) {
    const list = resourcesByPage.get(row.resource.pageId) ?? [];
    list.push(toResourceItem(row.resource, row.favoriteResourceId !== null));
    resourcesByPage.set(row.resource.pageId, list);
  }
  return pageRows.map((page) =>
    toPageDetail(page, resourcesByPage.get(page.id) ?? [])
  );
}

export async function getPageById(userId: string, pageId: string) {
  const db = getDb();
  const rows = await db
    .select({ page: pages })
    .from(pages)
    .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
    .where(and(eq(pages.id, pageId), eq(notebooks.userId, userId)))
    .limit(1);
  const page = rows[0]?.page;
  if (!page) throw new ServiceError('Feuille introuvable.', 404);

  const resourceRows = await db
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

  return toPageDetail(
    page,
    resourceRows.map((row) =>
      toResourceItem(row.resource, row.favoriteResourceId !== null)
    )
  );
}

export async function deletePage(userId: string, pageId: string) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [ownedPage] = await tx
      .select({ pageId: pages.id, notebookId: notebooks.id })
      .from(pages)
      .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
      .where(and(eq(pages.id, pageId), eq(notebooks.userId, userId)))
      .for('update')
      .limit(1);
    if (!ownedPage) return 'not_found' as const;

    const allPages = await tx
      .select({ id: pages.id, pageNumber: pages.pageNumber })
      .from(pages)
      .where(eq(pages.notebookId, ownedPage.notebookId))
      .orderBy(pages.pageNumber);
    if (allPages.length <= 1) return 'last_page' as const;

    await tx.delete(pages).where(eq(pages.id, pageId));
    const remaining = allPages.filter((page) => page.id !== pageId);
    const removedPageNumber =
      allPages.find((page) => page.id === pageId)?.pageNumber ?? 0;
    const laterIds = remaining
      .filter((page) => page.pageNumber > removedPageNumber)
      .map((page) => page.id);
    if (laterIds.length) {
      const offset =
        Math.max(...allPages.map((page) => page.pageNumber)) + 1;
      await tx
        .update(pages)
        .set({ pageNumber: sql`${pages.pageNumber} + ${offset}` })
        .where(inArray(pages.id, laterIds));
    }
    for (const [index, page] of remaining.entries()) {
      const expected = index + 1;
      if (page.pageNumber !== expected) {
        await tx
          .update(pages)
          .set({ pageNumber: expected })
          .where(eq(pages.id, page.id));
      }
    }
    await tx
      .update(notebooks)
      .set({ updatedAt: new Date() })
      .where(eq(notebooks.id, ownedPage.notebookId));
    return 'deleted' as const;
  });
}
