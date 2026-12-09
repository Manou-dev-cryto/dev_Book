import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Edit3,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { NotebookSummary } from '../../types/devbook.ts';
import { NotebookModal } from './NotebookModal.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';

interface DashboardViewProps {
  notebooks: NotebookSummary[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenNotebook: (notebookId: string) => void;
  onCreateNotebook: (values: {
    title: string;
    description: string;
  }) => Promise<void>;
  onUpdateNotebook: (
    notebookId: string,
    values: { title: string; description: string }
  ) => Promise<void>;
  onDeleteNotebook: (notebookId: string) => Promise<void>;
}

export function DashboardView({
  notebooks,
  loading,
  error,
  onRetry,
  onOpenNotebook,
  onCreateNotebook,
  onUpdateNotebook,
  onDeleteNotebook,
}: DashboardViewProps) {
  const [filterText, setFilterText] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editingNotebook, setEditingNotebook] =
    useState<NotebookSummary | null>(null);
  const [deletingNotebook, setDeletingNotebook] =
    useState<NotebookSummary | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const filteredNotebooks = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return notebooks;
    return notebooks.filter(
      (nb) =>
        nb.title.toLowerCase().includes(q) ||
        nb.description.toLowerCase().includes(q)
    );
  }, [notebooks, filterText]);

  const handleConfirmDelete = async () => {
    if (!deletingNotebook || deletingBusy) return;
    setDeletingBusy(true);
    setActionError(null);
    try {
      await onDeleteNotebook(deletingNotebook.id);
      setDeletingNotebook(null);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Impossible de supprimer ce cahier.'
      );
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-24 md:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2D9C8] pb-6">
        <div>
          <p className="text-xs font-medium text-[#996C3E]">
            Bibliothèque personnelle
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#1F1A17]">
            Tes cahiers DevBook
          </h1>
          <p className="mt-1.5 text-sm text-[#5E544C]">
            Ouvre un cahier pour feuilleter ses pages et organiser tes
            ressources par six emplacements.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nouveau cahier</span>
        </button>
      </div>

      {notebooks.length > 0 && (
        <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search className="w-4 h-4 text-[#5E544C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Retrouver un cahier par nom…"
              aria-label="Retrouver un cahier"
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-[#D4C7B2] bg-[#FAF6EE] text-sm text-[#1F1A17] placeholder:text-[#5E544C]/70 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]"
            />
          </div>
          <p className="text-xs font-mono tabular-nums text-[#5E544C]">
            {filteredNotebooks.length} cahier
            {filteredNotebooks.length > 1 ? 's' : ''}
          </p>
        </div>
      )}

      {(error || actionError) && (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center justify-between gap-4"
        >
          <span>{error || actionError}</span>
          {error && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-white border border-red-200 text-xs font-medium text-red-800 hover:bg-red-100 whitespace-nowrap cursor-pointer"
            >
              Réessayer
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-52 rounded-2xl border border-[#E2D9C8] bg-[#FAF6EE] p-6 animate-pulse"
            >
              <div className="h-5 w-2/3 bg-[#EFE8DA] rounded" />
              <div className="mt-3 h-4 w-full bg-[#EFE8DA] rounded" />
              <div className="mt-2 h-4 w-4/5 bg-[#EFE8DA] rounded" />
              <div className="mt-10 h-4 w-1/2 bg-[#EFE8DA] rounded" />
            </div>
          ))}
        </div>
      ) : notebooks.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-[#E2D9C8] bg-[#FAF6EE] overflow-hidden grid grid-cols-1 lg:grid-cols-12 notebook-shadow">
          <div className="lg:col-span-5 h-56 lg:h-auto bg-[#3B2820]">
            <img
              src="/src/assets/images/devbook_cover_craft_1796742705317.jpg"
              alt="Cahier relié en cuir brun foncé fermé par un fermoir en bronze"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
            <h2 className="font-display text-2xl font-semibold text-[#1F1A17]">
              Crée ton premier cahier
            </h2>
            <p className="mt-2 text-sm text-[#5E544C] leading-relaxed max-w-lg">
              Aucun cahier enregistré pour le moment. Crée un premier carnet
              pour centraliser tes liens GitHub, documentations, applications et
              outils favoris.
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Créer mon premier cahier</span>
              </button>
            </div>
          </div>
        </div>
      ) : filteredNotebooks.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-[#E2D9C8] bg-[#FAF6EE] p-8 text-center">
          <p className="text-sm text-[#5E544C]">
            Aucun cahier ne correspond à « {filterText} ».
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredNotebooks.map((nb) => (
            <article
              key={nb.id}
              className="group relative flex rounded-2xl border border-[#E2D9C8] bg-[#FAF6EE] overflow-hidden notebook-shadow hover:border-[#B48454] transition-colors"
            >
              <div
                aria-hidden="true"
                className="w-5 shrink-0 leather-spine flex flex-col items-center justify-evenly py-5"
              >
                <span className="w-2 h-2 rounded-full bg-[#B48454]/60" />
                <span className="w-2 h-2 rounded-full bg-[#B48454]/60" />
                <span className="w-2 h-2 rounded-full bg-[#B48454]/60" />
              </div>

              <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between min-w-0">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenNotebook(nb.id)}
                      className="text-left font-display text-lg font-semibold text-[#1F1A17] hover:text-[#6D28D9] transition-colors line-clamp-2 cursor-pointer"
                    >
                      {nb.title}
                    </button>
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-6 bg-[#B48454] rounded-b-sm shrink-0 -mt-5 mr-1"
                    />
                  </div>

                  <p className="mt-2 text-sm text-[#5E544C] line-clamp-2 min-h-[2.5rem]">
                    {nb.description || 'Cahier de ressources développeur.'}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-[#E2D9C8]">
                  <div className="flex items-center gap-2 text-xs text-[#5E544C] font-mono tabular-nums">
                    <span>
                      {nb.pageCount} feuille{nb.pageCount > 1 ? 's' : ''}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {nb.resourceCount} ressource
                      {nb.resourceCount > 1 ? 's' : ''}
                    </span>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenNotebook(nb.id)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Ouvrir</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingNotebook(nb)}
                        aria-label={`Modifier ${nb.title}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5E544C] hover:bg-[#EFE8DA] hover:text-[#1F1A17] transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingNotebook(nb)}
                        aria-label={`Supprimer ${nb.title}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5E544C] hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <NotebookModal
        open={createOpen}
        mode="create"
        onClose={() => setCreateOpen(false)}
        onSubmit={onCreateNotebook}
      />

      <NotebookModal
        open={Boolean(editingNotebook)}
        mode="edit"
        initialTitle={editingNotebook?.title || ''}
        initialDescription={editingNotebook?.description || ''}
        onClose={() => setEditingNotebook(null)}
        onSubmit={async (values) => {
          if (!editingNotebook) return;
          await onUpdateNotebook(editingNotebook.id, values);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingNotebook)}
        title="Supprimer ce cahier ?"
        description={`Le cahier « ${deletingNotebook?.title || ''} » ainsi que toutes ses feuilles et ressources associées seront définitivement supprimés.`}
        confirmLabel="Supprimer le cahier"
        busy={deletingBusy}
        onCancel={() => setDeletingNotebook(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
