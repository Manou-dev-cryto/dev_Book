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
    headers,
    credentials: 'same-origin',
  });
  if (response.status === 204) return undefined as T;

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

  getNotebook: (notebookId: string) =>
    apiFetch<NotebookDetail>(`/notebooks/${notebookId}`),

  updateNotebook: (
    notebookId: string,
    payload: { title: string; description: string }
  ) =>
    apiFetch<NotebookSummary>(`/notebooks/${notebookId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteNotebook: (notebookId: string) =>
    apiFetch<{ deletedId: string }>(`/notebooks/${notebookId}`, {
      method: 'DELETE',
    }),

  createPage: (notebookId: string) =>
    apiFetch<PageDetail>(`/notebooks/${notebookId}/pages`, {
      method: 'POST',
    }),

  getPagesByNotebook: (notebookId: string) =>
    apiFetch<PageDetail[]>(`/notebooks/${notebookId}/pages`),

  getPageById: (pageId: string) =>
    apiFetch<PageDetail>(`/pages/${pageId}`),

  getResourcesByPage: (pageId: string) =>
    apiFetch<ResourceItem[]>(`/pages/${pageId}/resources`),

  deletePage: (pageId: string) =>
    apiFetch<{ deletedId: string }>(`/pages/${pageId}`, {
      method: 'DELETE',
    }),

  createResource: (
    pageId: string,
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
    resourceId: string,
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

  deleteResource: (resourceId: string) =>
    apiFetch<{ deletedId: string }>(`/resources/${resourceId}`, {
      method: 'DELETE',
    }),

  toggleFavorite: (resourceId: string) =>
    apiFetch<{ isFavorite: boolean }>(`/resources/${resourceId}/favorite`, {
      method: 'POST',
    }),

  addFavorite: (resourceId: string) =>
    apiFetch<void>('/favorites', {
      method: 'POST',
      body: JSON.stringify({ resourceId }),
    }),

  removeFavorite: (resourceId: string) =>
    apiFetch<void>(`/favorites/${resourceId}`, { method: 'DELETE' }),

  listFavorites: () => apiFetch<ResourceItem[]>('/favorites'),

  searchResources: (query: string, category?: string) => {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (category && category !== 'Toutes') params.set('category', category);
    const qs = params.toString();
    return apiFetch<ResourceItem[]>(`/search${qs ? `?${qs}` : ''}`);
  },

  fetchMetadata: (url: string) =>
    apiFetch<UrlMetadataPreview>('/metadata', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
};
