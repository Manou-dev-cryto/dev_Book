import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db/neon.ts';
import {
  favorites,
  notebooks,
  pages,
  resources,
} from '../db/neon-schema.ts';
import type {
  NotebookDetail,
  NotebookSummary,
  ResourceItem,
} from '../types/devbook.ts';
import type { notebookInputSchema } from '../types/devbook.ts';
import type { z } from 'zod';

type NotebookInput = z.infer<typeof notebookInputSchema>;

function asCategory(value: string): ResourceItem['category'] {
  const categories: readonly string[] = [
    'Projet',
    'Site web',
    'Application',
    'Outil dev',
    'Documentation',
    'Autre',
  ];
  return categories.includes(value)
    ? (value as ResourceItem['category'])
    : 'Autre';
}

export async function getNotebooks(userId: string): Promise<NotebookSummary[]> {
  const userNotebooks = await db
    .select()
    .from(notebooks)
    .where(eq(notebooks.userId, userId))
    .orderBy(desc(notebooks.updatedAt));

  if (userNotebooks.length === 0) return [];

  const notebookIds = userNotebooks.map((notebook) => notebook.id);
  const pageRows = await db
    .select({ id: pages.id, notebookId: pages.notebookId })
    .from(pages)
    .where(inArray(pages.notebookId, notebookIds));

  const pageIds = pageRows.map((page) => page.id);
  const resourceCounts = new Map<number, number>();
  if (pageIds.length > 0) {
    const rows = await db
      .select({
        pageId: resources.pageId,
        count: sql<number>`count(*)::int`,
      })
      .from(resources)
      .where(inArray(resources.pageId, pageIds))
      .groupBy(resources.pageId);
    for (const row of rows) resourceCounts.set(row.pageId, row.count);
  }

  const pageCounts = new Map<number, number>();
  const resourceCountsByNotebook = new Map<number, number>();
  for (const page of pageRows) {
    pageCounts.set(page.notebookId, (pageCounts.get(page.notebookId) ?? 0) + 1);
    resourceCountsByNotebook.set(
      page.notebookId,
      (resourceCountsByNotebook.get(page.notebookId) ?? 0) +
        (resourceCounts.get(page.id) ?? 0)
    );
  }

  return userNotebooks.map((notebook) => ({
    id: notebook.id,
    title: notebook.title,
    description: notebook.description,
    pageCount: pageCounts.get(notebook.id) ?? 0,
    resourceCount: resourceCountsByNotebook.get(notebook.id) ?? 0,
    createdAt: notebook.createdAt.toISOString(),
    updatedAt: notebook.updatedAt.toISOString(),
  }));
}

export async function createNotebook(
  userId: string,
  input: NotebookInput
): Promise<NotebookSummary> {
  const created = await db.transaction(async (tx) => {
    const [notebook] = await tx
      .insert(notebooks)
      .values({
        userId,
        title: input.title,
        description: input.description,
      })
      .returning();

    await tx.insert(pages).values({
      notebookId: notebook.id,
      pageNumber: 1,
    });

    return notebook;
  });

  return {
    id: created.id,
    title: created.title,
    description: created.description,
    pageCount: 1,
    resourceCount: 0,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function getNotebookById(
  userId: string,
  notebookId: number
): Promise<NotebookDetail | null> {
  const [notebook] = await db
    .select()
    .from(notebooks)
    .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)));

  if (!notebook) return null;

  const notebookPages = await db
    .select()
    .from(pages)
    .where(eq(pages.notebookId, notebookId))
    .orderBy(asc(pages.pageNumber));

  const pageIds = notebookPages.map((page) => page.id);
  const notebookResources =
    pageIds.length > 0
      ? await db
          .select()
          .from(resources)
          .where(inArray(resources.pageId, pageIds))
          .orderBy(asc(resources.position))
      : [];

  const resourceIds = notebookResources.map((resource) => resource.id);
  const favoriteIds = new Set<number>();
  if (resourceIds.length > 0) {
    const rows = await db
      .select({ resourceId: favorites.resourceId })
      .from(favorites)
      .where(
        and(
          eq(favorites.userId, userId),
          inArray(favorites.resourceId, resourceIds)
        )
      );
    for (const row of rows) favoriteIds.add(row.resourceId);
  }

  const resourcesByPage = new Map<number, typeof notebookResources>();
  for (const resource of notebookResources) {
    const pageResources = resourcesByPage.get(resource.pageId) ?? [];
    pageResources.push(resource);
    resourcesByPage.set(resource.pageId, pageResources);
  }

  return {
    id: notebook.id,
    title: notebook.title,
    description: notebook.description,
    createdAt: notebook.createdAt.toISOString(),
    updatedAt: notebook.updatedAt.toISOString(),
    pages: notebookPages.map((page) => ({
      id: page.id,
      notebookId: page.notebookId,
      pageNumber: page.pageNumber,
      createdAt: page.createdAt.toISOString(),
      resources: (resourcesByPage.get(page.id) ?? []).map((resource) => ({
        id: resource.id,
        pageId: resource.pageId,
        title: resource.title,
        url: resource.url,
        description: resource.description,
        imageUrl: resource.imageUrl,
        faviconUrl: resource.faviconUrl,
        category: asCategory(resource.category),
        position: resource.position,
        isFavorite: favoriteIds.has(resource.id),
        createdAt: resource.createdAt.toISOString(),
        updatedAt: resource.updatedAt.toISOString(),
      })),
    })),
  };
}

export async function updateNotebook(
  userId: string,
  notebookId: number,
  input: NotebookInput
): Promise<NotebookSummary | null> {
  const [updated] = await db
    .update(notebooks)
    .set({
      title: input.title,
      description: input.description,
      updatedAt: new Date(),
    })
    .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)))
    .returning({ id: notebooks.id });

  if (!updated) return null;
  return (await getNotebooks(userId)).find((notebook) => notebook.id === notebookId) ?? null;
}

export async function deleteNotebook(
  userId: string,
  notebookId: number
): Promise<number | null> {
  const [deleted] = await db
    .delete(notebooks)
    .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)))
    .returning({ id: notebooks.id });
  return deleted?.id ?? null;
}
