import type {
  NotebookDetail,
  NotebookSummary,
  PageDetail,
  ResourceCategory,
  ResourceItem,
  UrlMetadataPreview,
} from '../types/devbook.ts';

type TokenGetter = () => Promise<string>;

async function apiFetch<T>(
  path: string,
  getToken: TokenGetter,
  options: RequestInit = {}
): Promise<T> {
  const token = await getToken();
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`/api${path}`, {
    ...options,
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
  listNotebooks: (getToken: TokenGetter) =>
    apiFetch<NotebookSummary[]>('/notebooks', getToken),

  createNotebook: (
    getToken: TokenGetter,
    payload: { title: string; description: string }
  ) =>
    apiFetch<NotebookSummary>('/notebooks', getToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getNotebook: (getToken: TokenGetter, notebookId: string) =>
    apiFetch<NotebookDetail>(`/notebooks/${notebookId}`, getToken),

  updateNotebook: (
    getToken: TokenGetter,
    notebookId: string,
    payload: { title: string; description: string }
  ) =>
    apiFetch<NotebookSummary>(`/notebooks/${notebookId}`, getToken, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteNotebook: (getToken: TokenGetter, notebookId: string) =>
    apiFetch<{ deletedId: string }>(`/notebooks/${notebookId}`, getToken, {
      method: 'DELETE',
    }),

  createPage: (getToken: TokenGetter, notebookId: string) =>
    apiFetch<PageDetail>(`/notebooks/${notebookId}/pages`, getToken, {
      method: 'POST',
    }),

  getPagesByNotebook: (getToken: TokenGetter, notebookId: string) =>
    apiFetch<PageDetail[]>(`/notebooks/${notebookId}/pages`, getToken),

  getPageById: (getToken: TokenGetter, pageId: string) =>
    apiFetch<PageDetail>(`/pages/${pageId}`, getToken),

  getResourcesByPage: (getToken: TokenGetter, pageId: string) =>
    apiFetch<ResourceItem[]>(`/pages/${pageId}/resources`, getToken),

  deletePage: (getToken: TokenGetter, pageId: string) =>
    apiFetch<{ deletedId: string }>(`/pages/${pageId}`, getToken, {
      method: 'DELETE',
    }),

  createResource: (
    getToken: TokenGetter,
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
    apiFetch<ResourceItem>(`/pages/${pageId}/resources`, getToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateResource: (
    getToken: TokenGetter,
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
    apiFetch<ResourceItem>(`/resources/${resourceId}`, getToken, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteResource: (getToken: TokenGetter, resourceId: string) =>
    apiFetch<{ deletedId: string }>(`/resources/${resourceId}`, getToken, {
      method: 'DELETE',
    }),

  toggleFavorite: (getToken: TokenGetter, resourceId: string) =>
    apiFetch<{ isFavorite: boolean }>(
      `/resources/${resourceId}/favorite`,
      getToken,
      { method: 'POST' }
    ),

  addFavorite: (getToken: TokenGetter, resourceId: string) =>
    apiFetch<void>('/favorites', getToken, {
      method: 'POST',
      body: JSON.stringify({ resourceId }),
    }),

  removeFavorite: (getToken: TokenGetter, resourceId: string) =>
    apiFetch<void>(`/favorites/${resourceId}`, getToken, {
      method: 'DELETE',
    }),

  listFavorites: (getToken: TokenGetter) =>
    apiFetch<ResourceItem[]>('/favorites', getToken),

  searchResources: (
    getToken: TokenGetter,
    query: string,
    category?: string
  ) => {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (category && category !== 'Toutes') params.set('category', category);
    const qs = params.toString();
    return apiFetch<ResourceItem[]>(
      `/search${qs ? `?${qs}` : ''}`,
      getToken
    );
  },

  fetchMetadata: (getToken: TokenGetter, url: string) =>
    apiFetch<UrlMetadataPreview>('/metadata', getToken, {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
};
