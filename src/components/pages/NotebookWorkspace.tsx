import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FilePlus2,
  Plus,
  Trash2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type {
  NotebookDetail,
  ResourceCategory,
  ResourceItem,
  UrlMetadataPreview,
} from '../../types/devbook.ts';
import { ResourceCard } from '../resources/ResourceCard.tsx';
import { ResourceModal } from '../resources/ResourceModal.tsx';
import { NotebookModal } from '../notebook/NotebookModal.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';

interface NotebookWorkspaceProps {
  notebook: NotebookDetail | null;
  loading: boolean;
  error: string | null;
  initialPageNumber?: number;
  onBack: () => void;
  onRetry: () => void;
  onUpdateNotebook: (values: {
    title: string;
    description: string;
  }) => Promise<void>;
  onCreatePage: () => Promise<number>;
  onDeletePage: (pageId: string) => Promise<void>;
  onCreateResource: (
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
  ) => Promise<void>;
  onUpdateResource: (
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
  ) => Promise<void>;
  onDeleteResource: (resourceId: string) => Promise<void>;
  onToggleFavorite: (resource: ResourceItem) => Promise<void>;
  onFetchMetadata: (url: string) => Promise<UrlMetadataPreview>;
}

const SLOTS = [1, 2, 3, 4, 5, 6] as const;

export function NotebookWorkspace({
  notebook,
  loading,
  error,
  initialPageNumber = 1,
  onBack,
  onRetry,
  onUpdateNotebook,
  onCreatePage,
  onDeletePage,
  onCreateResource,
  onUpdateResource,
  onDeleteResource,
  onToggleFavorite,
  onFetchMetadata,
}: NotebookWorkspaceProps) {
  const [currentPageIdx, setCurrentPageIdx] = useState(0);
  const [editNotebookOpen, setEditNotebookOpen] = useState(false);

  const [resourceModalState, setResourceModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    position: number;
    resource: ResourceItem | null;
  }>({
    open: false,
    mode: 'create',
    position: 1,
    resource: null,
  });

  const [deletingResource, setDeletingResource] =
    useState<ResourceItem | null>(null);
  const [deletingPageOpen, setDeletingPageOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!notebook || notebook.pages.length === 0) return;
    const foundIdx = notebook.pages.findIndex(
      (p) => p.pageNumber === initialPageNumber
    );
    setCurrentPageIdx(foundIdx >= 0 ? foundIdx : 0);
  }, [notebook?.id, initialPageNumber]);

  useEffect(() => {
    if (!notebook) return;
    if (currentPageIdx >= notebook.pages.length) {
      setCurrentPageIdx(Math.max(0, notebook.pages.length - 1));
    }
  }, [notebook, currentPageIdx]);

  const currentPage = notebook?.pages[currentPageIdx] || null;

  const slotMap = useMemo(() => {
    const map = new Map<number, ResourceItem>();
    if (currentPage) {
      for (const r of currentPage.resources) {
        map.set(r.position, r);
      }
    }
    return map;
  }, [currentPage]);

  const usedCount = currentPage ? currentPage.resources.length : 0;
  const firstFreeSlot = SLOTS.find((slot) => !slotMap.has(slot)) ?? null;

  const handleAddPage = async () => {
    if (busyAction) return;
    setBusyAction(true);
    setActionError(null);
    try {
      const nextCount = await onCreatePage();
      setCurrentPageIdx(Math.max(0, nextCount - 1));
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Impossible d’ajouter une nouvelle feuille.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmDeletePage = async () => {
    if (!currentPage || busyAction) return;
    setBusyAction(true);
    setActionError(null);
    try {
      await onDeletePage(currentPage.id);
      setDeletingPageOpen(false);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Impossible de supprimer cette feuille.'
      );
      setDeletingPageOpen(false);
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmDeleteResource = async () => {
    if (!deletingResource || busyAction) return;
    setBusyAction(true);
    setActionError(null);
    try {
      await onDeleteResource(deletingResource.id);
      setDeletingResource(null);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Impossible de supprimer cette ressource.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="h-10 w-48 bg-[#FAF6EE] rounded-xl animate-pulse" />
        <div className="mt-6 h-[540px] rounded-2xl border border-[#E2D9C8] bg-[#FAF6EE] animate-pulse" />
      </div>
    );
  }

  if (error || !notebook) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF6EE] p-8 text-center">
          <p className="text-sm text-red-800">
            {error || 'Impossible de charger ce cahier.'}
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E2D9C8] bg-[#FDFBF7] text-sm font-medium text-[#1F1A17] cursor-pointer"
            >
              Retour aux cahiers
            </button>
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#6D28D9] text-white text-sm font-medium cursor-pointer"
            >
              Réessayer
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D4C7B2] bg-[#FAF6EE] hover:bg-[#FDFBF7] text-sm font-medium text-[#1F1A17] inline-flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Cahiers</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#1F1A17] truncate">
                {notebook.title}
              </h1>
              <button
                type="button"
                onClick={() => setEditNotebookOpen(true)}
                aria-label="Modifier les détails du cahier"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#5E544C] hover:bg-[#FAF6EE] hover:text-[#1F1A17] transition-colors shrink-0 cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
              </button>
            </div>
            {notebook.description && (
              <p className="text-xs sm:text-sm text-[#5E544C] truncate">
                {notebook.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (!firstFreeSlot) return;
              setResourceModalState({
                open: true,
                mode: 'create',
                position: firstFreeSlot,
                resource: null,
              });
            }}
            disabled={!firstFreeSlot || !currentPage}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>
              {firstFreeSlot ? 'Ajouter une ressource' : 'Feuille complète (6/6)'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleAddPage}
            disabled={busyAction}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D4C7B2] bg-[#FAF6EE] hover:bg-[#FDFBF7] text-sm font-medium text-[#1F1A17] inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4 text-[#996C3E]" />
            <span>Nouvelle feuille</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {actionError}
        </div>
      )}

      {/* Physical Notebook Shell */}
      <div className="rounded-2xl border border-[#D4C7B2] bg-[#FAF6EE] overflow-hidden notebook-shadow flex flex-col lg:flex-row">
        {/* Dark Brown Leather Spine (top accent bar on mobile, stitched spine on desktop) */}
        <div
          aria-hidden="true"
          className="h-3 lg:h-auto lg:w-9 shrink-0 leather-spine flex lg:flex-col items-center justify-evenly px-6 lg:px-0 lg:py-10"
        >
          {[1, 2, 3, 4, 5].map((dot) => (
            <span
              key={dot}
              className="w-2.5 h-2.5 rounded-full bg-[#B48454]/70 ring-2 ring-[#2B1C16]"
            />
          ))}
        </div>

        {/* Ivory Page Canvas */}
        <div className="flex-1 paper-ruled p-4 sm:p-6 lg:p-8 min-w-0">
          {/* Page Header & Pagination Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E2D9C8]">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-display text-lg font-semibold text-[#1F1A17] tabular-nums">
                Feuille {currentPage?.pageNumber ?? 1}
              </span>
              <span aria-hidden="true" className="text-[#B48454]">
                /
              </span>
              <span className="font-mono text-xs tabular-nums text-[#5E544C]">
                {notebook.pages.length} au total
              </span>
              <span aria-hidden="true" className="text-[#B48454]">
                ·
              </span>
              <span className="font-mono text-xs tabular-nums text-[#3B2820] font-medium">
                {usedCount} / 6 emplacements utilisés
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPageIdx((i) => Math.max(0, i - 1))}
                disabled={currentPageIdx === 0}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[#D4C7B2] bg-[#FDFBF7] hover:bg-[#EFE8DA] text-xs font-medium text-[#1F1A17] inline-flex items-center gap-1 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Précédente</span>
              </button>

              <div className="flex items-center gap-1 bg-[#EFE8DA] p-1 rounded-xl border border-[#E2D9C8] overflow-x-auto max-w-full">
                {notebook.pages.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setCurrentPageIdx(idx)}
                    className={`min-h-[36px] min-w-[36px] px-2.5 rounded-lg text-xs font-mono tabular-nums font-medium transition-colors cursor-pointer ${
                      idx === currentPageIdx
                        ? 'bg-[#3B2820] text-[#FAF6EE] shadow-sm'
                        : 'text-[#5E544C] hover:text-[#1F1A17]'
                    }`}
                  >
                    {p.pageNumber}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  setCurrentPageIdx((i) =>
                    Math.min(notebook.pages.length - 1, i + 1)
                  )
                }
                disabled={currentPageIdx >= notebook.pages.length - 1}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[#D4C7B2] bg-[#FDFBF7] hover:bg-[#EFE8DA] text-xs font-medium text-[#1F1A17] inline-flex items-center gap-1 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <span>Suivante</span>
                <ChevronRight className="w-4 h-4" />
              </button>

              {notebook.pages.length > 1 && currentPage && (
                <button
                  type="button"
                  onClick={() => setDeletingPageOpen(true)}
                  aria-label="Supprimer cette feuille"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#E2D9C8] bg-[#FDFBF7] text-[#5E544C] hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* 6 Slots Sheet Grid */}
          <AnimatePresence mode="wait">
            <motion.div
              key={currentPage?.id ?? 'empty'}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="mt-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
            >
              {SLOTS.map((slotNumber) => {
                const existing = slotMap.get(slotNumber);
                if (existing) {
                  return (
                    <ResourceCard
                      key={`slot-${slotNumber}-${existing.id}`}
                      resource={existing}
                      onToggleFavorite={onToggleFavorite}
                      onEdit={(res) =>
                        setResourceModalState({
                          open: true,
                          mode: 'edit',
                          position: res.position,
                          resource: res,
                        })
                      }
                      onDelete={(res) => setDeletingResource(res)}
                    />
                  );
                }

                return (
                  <div
                    key={`empty-${slotNumber}`}
                    className="min-h-[260px] rounded-2xl border border-dashed border-[#CBBCA6] bg-[#FDFBF7]/70 p-6 flex flex-col items-center justify-center text-center"
                  >
                    <p className="font-mono text-xs tabular-nums text-[#996C3E]">
                      Emplacement {slotNumber}
                    </p>
                    <p className="mt-1.5 text-sm font-medium text-[#1F1A17]">
                      Case disponible
                    </p>
                    <p className="mt-1 text-xs text-[#5E544C] max-w-[22ch]">
                      Enregistre un projet, une doc, une application ou un outil.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setResourceModalState({
                          open: true,
                          mode: 'create',
                          position: slotNumber,
                          resource: null,
                        })
                      }
                      className="mt-5 min-h-[44px] px-4 py-2 rounded-xl border border-[#6D28D9]/30 bg-[#FAF6EE] hover:bg-[#6D28D9] text-[#6D28D9] hover:text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Ajouter une ressource</span>
                    </button>
                  </div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <NotebookModal
        open={editNotebookOpen}
        mode="edit"
        initialTitle={notebook.title}
        initialDescription={notebook.description}
        onClose={() => setEditNotebookOpen(false)}
        onSubmit={onUpdateNotebook}
      />

      <ResourceModal
        open={resourceModalState.open}
        mode={resourceModalState.mode}
        position={resourceModalState.position}
        initialResource={resourceModalState.resource}
        onClose={() =>
          setResourceModalState((prev) => ({ ...prev, open: false }))
        }
        onFetchMetadata={onFetchMetadata}
        onSubmit={async (values) => {
          if (!currentPage) return;
          if (resourceModalState.mode === 'create') {
            await onCreateResource(currentPage.id, values);
          } else if (resourceModalState.resource) {
            await onUpdateResource(resourceModalState.resource.id, values);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingResource)}
        title="Supprimer cette ressource ?"
        description={`La ressource « ${deletingResource?.title || ''} » sera retirée de l’emplacement ${deletingResource?.position ?? ''}.`}
        confirmLabel="Supprimer"
        busy={busyAction}
        onCancel={() => setDeletingResource(null)}
        onConfirm={handleConfirmDeleteResource}
      />

      <ConfirmDialog
        open={deletingPageOpen}
        title={`Supprimer la feuille ${currentPage?.pageNumber ?? ''} ?`}
        description="Toutes les ressources enregistrées sur cette feuille seront supprimées définitivement."
        confirmLabel="Supprimer la feuille"
        busy={busyAction}
        onCancel={() => setDeletingPageOpen(false)}
        onConfirm={handleConfirmDeletePage}
      />
    </div>
  );
}
