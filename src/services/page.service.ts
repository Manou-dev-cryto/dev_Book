import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { ApiError } from '../lib/api/errors.ts';
import { db } from '../db/neon.ts';
import { notebooks, pages } from '../db/neon-schema.ts';
import { getNotebookById } from './notebook.service.ts';
import type { PageDetail } from '../types/devbook.ts';

export async function createPage(
  userId: string,
  notebookId: number
): Promise<PageDetail | null> {
  return db.transaction(async (tx) => {
    const [notebook] = await tx
      .select({ id: notebooks.id })
      .from(notebooks)
      .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)))
      .for('update');

    if (!notebook) return null;

    const [latestPage] = await tx
      .select({ pageNumber: pages.pageNumber })
      .from(pages)
      .where(eq(pages.notebookId, notebookId))
      .orderBy(desc(pages.pageNumber))
      .limit(1);

    const [page] = await tx
      .insert(pages)
      .values({
        notebookId,
        pageNumber: (latestPage?.pageNumber ?? 0) + 1,
      })
      .returning();

    await tx
      .update(notebooks)
      .set({ updatedAt: new Date() })
      .where(eq(notebooks.id, notebookId));

    return {
      id: page.id,
      notebookId: page.notebookId,
      pageNumber: page.pageNumber,
      createdAt: page.createdAt.toISOString(),
      resources: [],
    };
  });
}

export async function getPages(
  userId: string,
  notebookId: number
): Promise<PageDetail[] | null> {
  const notebook = await getNotebookById(userId, notebookId);
  return notebook?.pages ?? null;
}

export async function getPageById(
  userId: string,
  pageId: number
): Promise<PageDetail | null> {
  const [page] = await db
    .select({ page: pages, notebookId: notebooks.id })
    .from(pages)
    .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
    .where(and(eq(pages.id, pageId), eq(notebooks.userId, userId)));

  if (!page) return null;
  const notebook = await getNotebookById(userId, page.notebookId);
  return notebook?.pages.find((entry) => entry.id === pageId) ?? null;
}

export async function deletePage(
  userId: string,
  pageId: number
): Promise<number | null> {
  const result = await db.transaction(async (tx) => {
    const [ownedPage] = await tx
      .select({
        pageId: pages.id,
        notebookId: notebooks.id,
      })
      .from(pages)
      .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
      .where(and(eq(pages.id, pageId), eq(notebooks.userId, userId)));

    if (!ownedPage) return { status: 'not_found' as const };

    const [notebook] = await tx
      .select({ id: notebooks.id })
      .from(notebooks)
      .where(and(eq(notebooks.id, ownedPage.notebookId), eq(notebooks.userId, userId)))
      .for('update');

    if (!notebook) return { status: 'not_found' as const };

    const siblingPages = await tx
      .select({ id: pages.id, pageNumber: pages.pageNumber })
      .from(pages)
      .where(eq(pages.notebookId, notebook.id))
      .orderBy(asc(pages.pageNumber));

    if (siblingPages.length <= 1) {
      return { status: 'last_page' as const };
    }

    await tx.delete(pages).where(eq(pages.id, ownedPage.pageId));

    const remaining = siblingPages.filter((page) => page.id !== ownedPage.pageId);
    const offset = siblingPages[siblingPages.length - 1].pageNumber + remaining.length + 1;
    await tx
      .update(pages)
      .set({ pageNumber: sql`${pages.pageNumber} + ${offset}` })
      .where(eq(pages.notebookId, notebook.id));

    for (let index = 0; index < remaining.length; index += 1) {
      await tx
        .update(pages)
        .set({ pageNumber: index + 1 })
        .where(eq(pages.id, remaining[index].id));
    }

    await tx
      .update(notebooks)
      .set({ updatedAt: new Date() })
      .where(eq(notebooks.id, notebook.id));

    return { status: 'deleted' as const, id: ownedPage.pageId };
  });

  if (result.status === 'not_found') return null;
  if (result.status === 'last_page') {
    throw new ApiError('Un cahier doit conserver au moins une feuille.', 400);
  }
  return result.id;
}
