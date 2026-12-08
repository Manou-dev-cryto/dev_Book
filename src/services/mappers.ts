import {
  RESOURCE_CATEGORIES,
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
} from '../types/database.ts';

export function asCategory(value: string): ResourceCategory {
  return (RESOURCE_CATEGORIES as readonly string[]).includes(value)
    ? (value as ResourceCategory)
    : 'Autre';
}

export function toResourceItem(
  resource: ResourceRow,
  isFavorite = false,
  origin?: { notebookId: string; notebookTitle: string; pageNumber: number }
): ResourceItem {
  return {
    id: resource.id,
    pageId: resource.page_id,
    title: resource.title,
    url: resource.url,
    description: resource.description,
    imageUrl: resource.image_url,
    faviconUrl: resource.favicon_url,
    category: asCategory(resource.category),
    position: resource.position,
    isFavorite,
    ...(origin && {
      notebookId: origin.notebookId,
      notebookTitle: origin.notebookTitle,
      pageNumber: origin.pageNumber,
    }),
    createdAt: resource.created_at,
    updatedAt: resource.updated_at,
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
    createdAt: notebook.created_at,
    updatedAt: notebook.updated_at,
  };
}

export function toPageDetail(
  page: PageRow,
  resources: ResourceItem[] = []
): PageDetail {
  return {
    id: page.id,
    notebookId: page.notebook_id,
    pageNumber: page.page_number,
    createdAt: page.created_at,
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
    createdAt: notebook.created_at,
    updatedAt: notebook.updated_at,
    pages,
  };
}
