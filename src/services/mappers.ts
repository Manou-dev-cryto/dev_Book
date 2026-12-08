import {
  type NotebookDetail,
  type NotebookSummary,
  type PageDetail,
  type ResourceCategory,
  type ResourceItem,
} from '../types/devbook.ts';
import type {
  NotebookRow,
  PageRow,
  ResourceRow,
} from '../db/schema.ts';

export function toResourceItem(
  resource: ResourceRow,
  isFavorite = false,
  origin?: { notebookId: string; notebookTitle: string; pageNumber: number }
): ResourceItem {
  return {
    id: resource.id,
    pageId: resource.pageId,
    title: resource.title,
    url: resource.url,
    description: resource.description,
    imageUrl: resource.imageUrl,
    faviconUrl: resource.faviconUrl,
    category: resource.category as ResourceCategory,
    position: resource.position,
    isFavorite,
    ...(origin && {
      notebookId: origin.notebookId,
      notebookTitle: origin.notebookTitle,
      pageNumber: origin.pageNumber,
    }),
    createdAt: resource.createdAt.toISOString(),
    updatedAt: resource.updatedAt.toISOString(),
  };
}

export function toNotebookSummary(
  notebook: NotebookRow,
  pageCount = 0,
  resourceCount = 0
): NotebookSummary {
  return {
    id: notebook.id,
    title: notebook.title,
    description: notebook.description,
    pageCount,
    resourceCount,
    createdAt: notebook.createdAt.toISOString(),
    updatedAt: notebook.updatedAt.toISOString(),
  };
}

export function toPageDetail(
  page: PageRow,
  resources: ResourceItem[] = []
): PageDetail {
  return {
    id: page.id,
    notebookId: page.notebookId,
    pageNumber: page.pageNumber,
    createdAt: page.createdAt.toISOString(),
    resources,
  };
}

export function toNotebookDetail(
  notebook: NotebookRow,
  pages: PageDetail[]
): NotebookDetail {
  return {
    id: notebook.id,
    title: notebook.title,
    description: notebook.description,
    createdAt: notebook.createdAt.toISOString(),
    updatedAt: notebook.updatedAt.toISOString(),
    pages,
  };
}
