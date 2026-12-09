import 'server-only';
import { and, count, countDistinct, desc, eq } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { favorites, notebooks, pages, resources } from '../db/schema.ts';
import type { NotebookInput } from '../types/devbook.ts';
import { ServiceError } from './errors.ts';
import {
  toNotebookDetail,
  toNotebookSummary,
  toPageDetail,
  toResourceItem,
} from './mappers.ts';

export async function createNotebook(userId: string, input: NotebookInput) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [notebook] = await tx
      .insert(notebooks)
      .values({ userId, title: input.title, description: input.description })
      .returning();
    if (!notebook) {
      throw new ServiceError('Impossible de créer le cahier.', 500);
    }
    await tx.insert(pages).values({ notebookId: notebook.id, pageNumber: 1 });
    return notebook;
  });
}

export async function getNotebooks(userId: string) {
  const db = getDb();
  const rows = await db
    .select({
      notebook: notebooks,
      pageCount: countDistinct(pages.id),
      resourceCount: count(resources.id),
    })
    .from(notebooks)
    .leftJoin(pages, eq(pages.notebookId, notebooks.id))
    .leftJoin(resources, eq(resources.pageId, pages.id))
    .where(eq(notebooks.userId, userId))
    .groupBy(notebooks.id)
    .orderBy(desc(notebooks.updatedAt));

  return rows.map(({ notebook, pageCount, resourceCount }) =>
    toNotebookSummary(notebook, Number(pageCount), Number(resourceCount))
  );
}

export async function getNotebookById(userId: string, notebookId: string) {
  const db = getDb();
  const rows = await db
    .select({
      notebook: notebooks,
      page: pages,
      resource: resources,
      favoriteResourceId: favorites.resourceId,
    })
    .from(notebooks)
    .leftJoin(pages, eq(pages.notebookId, notebooks.id))
    .leftJoin(resources, eq(resources.pageId, pages.id))
    .leftJoin(
      favorites,
      and(
        eq(favorites.resourceId, resources.id),
        eq(favorites.userId, userId)
      )
    )
    .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)))
    .orderBy(pages.pageNumber, resources.position);

  const first = rows[0];
  if (!first) throw new ServiceError('Cahier introuvable.', 404);

  const pagesById = new Map<
    string,
    { page: NonNullable<typeof first.page>; resources: ReturnType<typeof toResourceItem>[] }
  >();

  for (const row of rows) {
    if (!row.page) continue;
    let entry = pagesById.get(row.page.id);
    if (!entry) {
      entry = { page: row.page, resources: [] };
      pagesById.set(row.page.id, entry);
    }
    if (row.resource) {
      entry.resources.push(
        toResourceItem(row.resource, row.favoriteResourceId !== null)
      );
    }
  }

  return toNotebookDetail(
    first.notebook,
    [...pagesById.values()].map(({ page, resources: pageResources }) =>
      toPageDetail(page, pageResources)
    )
  );
}

export async function updateNotebook(
  userId: string,
  notebookId: string,
  input: NotebookInput
) {
  const db = getDb();
  const [notebook] = await db
    .update(notebooks)
    .set({
      title: input.title,
      description: input.description,
      updatedAt: new Date(),
    })
    .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)))
    .returning();
  if (!notebook) throw new ServiceError('Cahier introuvable.', 404);
  return notebook;
}

export async function deleteNotebook(userId: string, notebookId: string) {
  const db = getDb();
  const [deleted] = await db
    .delete(notebooks)
    .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)))
    .returning({ id: notebooks.id });
  if (!deleted) throw new ServiceError('Cahier introuvable.', 404);
  return deleted.id;
}
