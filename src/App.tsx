'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from './context/AuthContext.tsx';
import { devbookApi } from './services/api.ts';
import type {
  NotebookDetail,
  NotebookSummary,
  ResourceCategory,
  ResourceItem,
} from './types/devbook.ts';
import { LoginScreen } from './components/auth/LoginScreen.tsx';
import { TopNav, type AppRoute } from './components/layout/TopNav.tsx';
import { DashboardView } from './components/notebook/DashboardView.tsx';
import { NotebookWorkspace } from './components/pages/NotebookWorkspace.tsx';
import { FavoritesView } from './components/resources/FavoritesView.tsx';
import { SearchView } from './components/resources/SearchView.tsx';

function AuthenticatedApp({
  initialRoute,
  initialNotebookId,
}: {
  initialRoute: AppRoute;
  initialNotebookId?: string;
}) {
  const { user, logout } = useAuth();

  const [route, setRoute] = useState<AppRoute>(initialRoute);
  const [selectedNotebookId, setSelectedNotebookId] = useState<string | null>(
    initialNotebookId ?? null
  );
  const [targetPageNumber, setTargetPageNumber] = useState<number>(1);

  const [notebooks, setNotebooks] = useState<NotebookSummary[]>([]);
  const [notebooksLoading, setNotebooksLoading] = useState(true);
  const [notebooksError, setNotebooksError] = useState<string | null>(null);

  const [activeNotebook, setActiveNotebook] = useState<NotebookDetail | null>(
    null
  );
  const [notebookLoading, setNotebookLoading] = useState(false);
  const [notebookError, setNotebookError] = useState<string | null>(null);

  const [favorites, setFavorites] = useState<ResourceItem[]>([]);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [favoritesError, setFavoritesError] = useState<string | null>(null);

  const [searchResults, setSearchResults] = useState<ResourceItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const loadNotebooks = useCallback(async () => {
    setNotebooksLoading(true);
    setNotebooksError(null);
    try {
      const data = await devbookApi.listNotebooks();
      setNotebooks(data);
    } catch (err) {
      setNotebooksError(
        err instanceof Error ? err.message : 'Impossible de charger les cahiers.'
      );
    } finally {
      setNotebooksLoading(false);
    }
  }, []);

  const loadNotebookDetail = useCallback(
    async (notebookId: string) => {
      setNotebookLoading(true);
      setNotebookError(null);
      try {
        const data = await devbookApi.getNotebook(notebookId);
        setActiveNotebook(data);
      } catch (err) {
        setNotebookError(
          err instanceof Error
            ? err.message
            : 'Impossible de charger ce cahier.'
        );
      } finally {
        setNotebookLoading(false);
      }
    },
    []
  );

  const loadFavorites = useCallback(async () => {
    setFavoritesLoading(true);
    setFavoritesError(null);
    try {
      const data = await devbookApi.listFavorites();
      setFavorites(data);
    } catch (err) {
      setFavoritesError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les favoris.'
      );
    } finally {
      setFavoritesLoading(false);
    }
  }, []);

  const handleSearch = useCallback(
    async (query: string, category: string) => {
      setSearchLoading(true);
      setSearchError(null);
      try {
        const data = await devbookApi.searchResources(
          query,
          category
        );
        setSearchResults(data);
      } catch (err) {
        setSearchError(
          err instanceof Error
            ? err.message
            : 'Impossible d’effectuer la recherche.'
        );
      } finally {
        setSearchLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (initialRoute === 'favorites') {
      loadFavorites();
    } else {
      loadNotebooks();
    }
  }, [initialRoute, loadFavorites, loadNotebooks]);

  const openNotebook = async (notebookId: string, pageNumber = 1) => {
    setSelectedNotebookId(notebookId);
    setTargetPageNumber(pageNumber);
    setRoute('notebook');
    await loadNotebookDetail(notebookId);
  };

  useEffect(() => {
    if (initialNotebookId) {
      setSelectedNotebookId(initialNotebookId);
      setTargetPageNumber(1);
      setRoute('notebook');
      void loadNotebookDetail(initialNotebookId);
    }
  }, [initialNotebookId, loadNotebookDetail]);

  const handleNavigate = (next: 'dashboard' | 'favorites' | 'search') => {
    setRoute(next);
    if (next === 'dashboard') {
      loadNotebooks();
    } else if (next === 'favorites') {
      loadFavorites();
    }
  };

  const handleCreateNotebook = async (values: {
    title: string;
    description: string;
  }) => {
    const created = await devbookApi.createNotebook(values);
    setNotebooks((prev) => [created, ...prev]);
    await openNotebook(created.id, 1);
  };

  const handleUpdateNotebook = async (
    notebookId: string,
    values: { title: string; description: string }
  ) => {
    const updated = await devbookApi.updateNotebook(
      notebookId,
      values
    );
    setNotebooks((prev) =>
      prev.map((nb) =>
        nb.id === notebookId
          ? {
              ...nb,
              title: updated.title,
              description: updated.description,
              updatedAt: updated.updatedAt,
            }
          : nb
      )
    );
    setActiveNotebook((prev) =>
      prev && prev.id === notebookId
        ? {
            ...prev,
            title: updated.title,
            description: updated.description,
            updatedAt: updated.updatedAt,
          }
        : prev
    );
  };

  const handleDeleteNotebook = async (notebookId: string) => {
    await devbookApi.deleteNotebook(notebookId);
    setNotebooks((prev) => prev.filter((nb) => nb.id !== notebookId));
    if (selectedNotebookId === notebookId) {
      setSelectedNotebookId(null);
      setActiveNotebook(null);
      setRoute('dashboard');
    }
  };

  const handleCreatePage = async () => {
    if (!activeNotebook) return 1;
    const createdPage = await devbookApi.createPage(
      activeNotebook.id
    );
    const nextPages = [...activeNotebook.pages, createdPage];
    setActiveNotebook({ ...activeNotebook, pages: nextPages });
    await loadNotebooks();
    return nextPages.length;
  };

  const handleDeletePage = async (pageId: string) => {
    if (!activeNotebook) return;
    await devbookApi.deletePage(pageId);
    await loadNotebookDetail(activeNotebook.id);
    await loadNotebooks();
  };

  const handleCreateResource = async (
    pageId: string,
    values: {
      title: string;
      url: string;
      description: string;
      category: ResourceCategory;
      position: number;
      imageUrl: string | null;
      faviconUrl: string | null;
    }
  ) => {
    if (!activeNotebook) return;
    const created = await devbookApi.createResource(pageId, values);
    setActiveNotebook((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        pages: prev.pages.map((p) =>
          p.id === pageId
            ? {
                ...p,
                resources: [...p.resources, created].sort(
                  (a, b) => a.position - b.position
                ),
              }
            : p
        ),
      };
    });
    loadNotebooks();
  };

  const handleUpdateResource = async (
    resourceId: string,
    values: {
      title: string;
      url: string;
      description: string;
      category: ResourceCategory;
      position: number;
      imageUrl: string | null;
      faviconUrl: string | null;
    }
  ) => {
    const updated = await devbookApi.updateResource(
      resourceId,
      values
    );
    setActiveNotebook((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        pages: prev.pages.map((p) => ({
          ...p,
          resources: p.resources
            .map((r) => (r.id === resourceId ? updated : r))
            .sort((a, b) => a.position - b.position),
        })),
      };
    });
  };

  const handleDeleteResource = async (resourceId: string) => {
    await devbookApi.deleteResource(resourceId);
    setActiveNotebook((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        pages: prev.pages.map((p) => ({
          ...p,
          resources: p.resources.filter((r) => r.id !== resourceId),
        })),
      };
    });
    loadNotebooks();
  };

  const handleToggleFavorite = async (resource: ResourceItem) => {
    const { isFavorite } = await devbookApi.toggleFavorite(
      resource.id
    );

    setActiveNotebook((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        pages: prev.pages.map((p) => ({
          ...p,
          resources: p.resources.map((r) =>
            r.id === resource.id ? { ...r, isFavorite } : r
          ),
        })),
      };
    });

    setSearchResults((prev) =>
      prev.map((r) => (r.id === resource.id ? { ...r, isFavorite } : r))
    );

    if (!isFavorite) {
      setFavorites((prev) => prev.filter((r) => r.id !== resource.id));
    } else if (route === 'favorites') {
      loadFavorites();
    }
  };

  return (
    <div className="min-h-screen bg-[#EFE8DA] text-[#1F1A17]">
      <TopNav
        activeRoute={route}
        userEmail={user?.email || ''}
        onNavigate={handleNavigate}
        onLogout={logout}
      />

      <main>
        {route === 'dashboard' && (
          <DashboardView
            notebooks={notebooks}
            loading={notebooksLoading}
            error={notebooksError}
            onRetry={loadNotebooks}
            onOpenNotebook={(id) => openNotebook(id, 1)}
            onCreateNotebook={handleCreateNotebook}
            onUpdateNotebook={handleUpdateNotebook}
            onDeleteNotebook={handleDeleteNotebook}
          />
        )}

        {route === 'notebook' && (
          <NotebookWorkspace
            notebook={activeNotebook}
            loading={notebookLoading}
            error={notebookError}
            initialPageNumber={targetPageNumber}
            onBack={() => handleNavigate('dashboard')}
            onRetry={() => {
              if (selectedNotebookId) loadNotebookDetail(selectedNotebookId);
            }}
            onUpdateNotebook={(values) =>
              activeNotebook
                ? handleUpdateNotebook(activeNotebook.id, values)
                : Promise.resolve()
            }
            onCreatePage={handleCreatePage}
            onDeletePage={handleDeletePage}
            onCreateResource={handleCreateResource}
            onUpdateResource={handleUpdateResource}
            onDeleteResource={handleDeleteResource}
            onToggleFavorite={handleToggleFavorite}
            onFetchMetadata={(url) =>
              devbookApi.fetchMetadata(url)
            }
          />
        )}

        {route === 'favorites' && (
          <FavoritesView
            favorites={favorites}
            loading={favoritesLoading}
            error={favoritesError}
            onRetry={loadFavorites}
            onToggleFavorite={handleToggleFavorite}
            onOpenOrigin={(nbId, pageNum) => openNotebook(nbId, pageNum)}
          />
        )}

        {route === 'search' && (
          <SearchView
            results={searchResults}
            loading={searchLoading}
            error={searchError}
            onSearch={handleSearch}
            onToggleFavorite={handleToggleFavorite}
            onOpenOrigin={(nbId, pageNum) => openNotebook(nbId, pageNum)}
          />
        )}
      </main>
    </div>
  );
}

function AppGate({
  initialRoute,
  initialNotebookId,
}: {
  initialRoute: AppRoute;
  initialNotebookId?: string;
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#EFE8DA] flex items-center justify-center p-6">
        <div className="text-center">
          <p className="font-display text-2xl font-semibold text-[#3B2820]">
            DevBook
          </p>
          <p className="mt-2 text-sm text-[#5E544C]">
            Ouverture de ton carnet…
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <AuthenticatedApp
      initialRoute={initialRoute}
      initialNotebookId={initialNotebookId}
    />
  );
}

export default function App({
  initialRoute = 'dashboard',
  initialNotebookId,
}: {
  initialRoute?: AppRoute;
  initialNotebookId?: string;
}) {
  return (
    <AppGate
      initialRoute={initialRoute}
      initialNotebookId={initialNotebookId}
    />
  );
}
