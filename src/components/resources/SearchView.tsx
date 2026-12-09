import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import {
  RESOURCE_CATEGORIES,
  type ResourceItem,
} from '../../types/devbook.ts';
import { ResourceCard } from './ResourceCard.tsx';

interface SearchViewProps {
  results: ResourceItem[];
  loading: boolean;
  error: string | null;
  onSearch: (query: string, category: string) => void;
  onToggleFavorite: (resource: ResourceItem) => Promise<void>;
  onOpenOrigin: (notebookId: string, pageNumber: number) => void;
}

const FILTER_OPTIONS = ['Toutes', ...RESOURCE_CATEGORIES] as const;

export function SearchView({
  results,
  loading,
  error,
  onSearch,
  onToggleFavorite,
  onOpenOrigin,
}: SearchViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('Toutes');

  useEffect(() => {
    const timer = setTimeout(() => {
      onSearch(query, category);
    }, 220);
    return () => clearTimeout(timer);
  }, [query, category, onSearch]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-24 md:pb-12">
      <div className="border-b border-[#E2D9C8] pb-6">
        <p className="text-xs font-medium text-[#996C3E]">
          Index global · Titre, catégorie, URL
        </p>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#1F1A17]">
          Rechercher une ressource
        </h1>
        <p className="mt-1.5 text-sm text-[#5E544C]">
          Filtre instantanément l’ensemble de tes ressources enregistrées par
          mot-clé, catégorie ou adresse web.
        </p>
      </div>

      <div className="mt-6 space-y-4">
        <div className="relative max-w-2xl">
          <Search className="w-4 h-4 text-[#5E544C] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ex. Tailwind, github.com, Documentation, Drizzle…"
            aria-label="Rechercher par titre, catégorie ou URL"
            className="w-full min-h-[48px] pl-11 pr-4 py-2.5 rounded-xl border border-[#D4C7B2] bg-[#FAF6EE] text-sm text-[#1F1A17] placeholder:text-[#5E544C]/65 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]"
          />
        </div>

        <div
          role="group"
          aria-label="Filtrer par catégorie"
          className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#FAF6EE] border border-[#E2D9C8] rounded-xl w-fit max-w-full"
        >
          {FILTER_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setCategory(option)}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                category === option
                  ? 'bg-[#3B2820] text-[#FAF6EE] shadow-sm'
                  : 'text-[#5E544C] hover:text-[#1F1A17] hover:bg-[#EFE8DA]'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <div className="mt-4 text-xs font-mono tabular-nums text-[#5E544C]">
        {loading
          ? 'Recherche en cours…'
          : `${results.length} résultat${results.length > 1 ? 's' : ''}`}
      </div>

      {loading ? (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-72 rounded-2xl border border-[#E2D9C8] bg-[#FAF6EE] animate-pulse"
            />
          ))}
        </div>
      ) : results.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-[#E2D9C8] bg-[#FAF6EE] p-10 text-center">
          <p className="text-sm text-[#5E544C]">
            Aucune ressource trouvée pour ces critères.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {results.map((item) => (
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
