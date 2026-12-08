import { Star } from 'lucide-react';
import type { ResourceItem } from '../../types/devbook.ts';
import { ResourceCard } from './ResourceCard.tsx';

interface FavoritesViewProps {
  favorites: ResourceItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onToggleFavorite: (resource: ResourceItem) => Promise<void>;
  onOpenOrigin: (notebookId: string, pageNumber: number) => void;
}

export function FavoritesView({
  favorites,
  loading,
  error,
  onRetry,
  onToggleFavorite,
  onOpenOrigin,
}: FavoritesViewProps) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-24 md:pb-12">
      <div className="border-b border-[#E2D9C8] pb-6">
        <p className="text-xs font-medium text-[#996C3E]">
          Accès rapide · Signets
        </p>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#1F1A17]">
          Ressources favorites
        </h1>
        <p className="mt-1.5 text-sm text-[#5E544C]">
          Retrouve ici tous les liens marqués comme favoris à travers tes
          différents cahiers.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[36px] px-3 py-1 rounded-lg bg-white border border-red-200 text-xs font-medium text-red-800 cursor-pointer"
          >
            Réessayer
          </button>
        </div>
      )}

      {loading ? (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-72 rounded-2xl border border-[#E2D9C8] bg-[#FAF6EE] animate-pulse"
            />
          ))}
        </div>
      ) : favorites.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-[#E2D9C8] bg-[#FAF6EE] p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#EFE8DA] border border-[#E2D9C8] text-[#996C3E] flex items-center justify-center mx-auto">
            <Star className="w-6 h-6" />
          </div>
          <h2 className="mt-4 font-display text-xl font-semibold text-[#1F1A17]">
            Aucun favori pour l’instant
          </h2>
          <p className="mt-2 text-sm text-[#5E544C] max-w-md mx-auto">
            Clique sur l’étoile d’une carte de ressource dans l’un de tes cahiers
            pour l’épingler ici.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {favorites.map((item) => (
            <ResourceCard
              key={item.id}
              resource={item}
              showOrigin
              onOpenOrigin={onOpenOrigin}
              onToggleFavorite={onToggleFavorite}
            />
          ))}
        </div>
      )}
    </div>
  );
}
