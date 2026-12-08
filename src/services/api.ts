import type {
  NotebookDetail,
  NotebookSummary,
  PageDetail,
  ResourceCategory,
  ResourceItem,
  UrlMetadataPreview,
} from '../types/devbook.ts';

// TODO(error-handling): Normalize API failures into localized messages and safe retry guidance.
async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: 'same-origin',
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'Une erreur serveur est survenue.'
    );
  }
  return data as T;
}

export const devbookApi = {
  listNotebooks: () => apiFetch<NotebookSummary[]>('/notebooks'),

  createNotebook: (payload: { title: string; description: string }) =>
    apiFetch<NotebookSummary>('/notebooks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getNotebook: (notebookId: number) =>
    apiFetch<NotebookDetail>(`/notebooks/${notebookId}`),

  updateNotebook: (
    notebookId: number,
    payload: { title: string; description: string }
  ) =>
    apiFetch<NotebookSummary>(`/notebooks/${notebookId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteNotebook: (notebookId: number) =>
    apiFetch<{ deletedId: number }>(`/notebooks/${notebookId}`, {
      method: 'DELETE',
    }),

  createPage: (notebookId: number) =>
    apiFetch<PageDetail>(`/notebooks/${notebookId}/pages`, {
      method: 'POST',
    }),

  deletePage: (pageId: number) =>
    apiFetch<{ deletedId: number }>(`/pages/${pageId}`, {
      method: 'DELETE',
    }),

  createResource: (
    pageId: number,
    payload: {
      title: string;
      url: string;
      description: string;
      category: ResourceCategory;
      position: number;
      imageUrl: string | null;
      faviconUrl: string | null;
    }
  ) =>
    apiFetch<ResourceItem>(`/pages/${pageId}/resources`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateResource: (
    resourceId: number,
    payload: {
      title: string;
      url: string;
      description: string;
      category: ResourceCategory;
      position?: number;
      imageUrl?: string | null;
      faviconUrl?: string | null;
    }
  ) =>
    apiFetch<ResourceItem>(`/resources/${resourceId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteResource: (resourceId: number) =>
    apiFetch<{ deletedId: number }>(`/resources/${resourceId}`, {
      method: 'DELETE',
    }),

  toggleFavorite: (resourceId: number) =>
    apiFetch<{ isFavorite: boolean }>(`/resources/${resourceId}/favorite`, {
      method: 'POST',
    }),

  listFavorites: () => apiFetch<ResourceItem[]>('/favorites'),

  searchResources: (query: string, category?: string) => {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (category && category !== 'Toutes') params.set('category', category);
    const queryString = params.toString();
    return apiFetch<ResourceItem[]>(
      `/search${queryString ? `?${queryString}` : ''}`
    );
  },

  fetchMetadata: (url: string) =>
    apiFetch<UrlMetadataPreview>('/metadata', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
};
