import { useState } from 'react';
import {
  BookOpen,
  Edit3,
  ExternalLink,
  Globe,
  Star,
  Trash2,
} from 'lucide-react';
import type { ResourceItem } from '../../types/devbook.ts';

interface ResourceCardProps {
  resource: ResourceItem;
  showOrigin?: boolean;
  onOpenOrigin?: (notebookId: string, pageNumber: number) => void;
  onEdit?: (resource: ResourceItem) => void;
  onDelete?: (resource: ResourceItem) => void;
  onToggleFavorite: (resource: ResourceItem) => void;
}

function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

export function ResourceCard({
  resource,
  showOrigin = false,
  onOpenOrigin,
  onEdit,
  onDelete,
  onToggleFavorite,
}: ResourceCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const [faviconFailed, setFaviconFailed] = useState(false);

  const domain = extractDomain(resource.url);
  const hasPreviewImage = Boolean(resource.imageUrl && !imageFailed);

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-[#E2D9C8] bg-[#FDFBF7] overflow-hidden hover:border-[#B48454] transition-colors">
      <div>
        <div className="relative h-36 bg-[#EFE8DA] border-b border-[#E2D9C8] overflow-hidden">
          {hasPreviewImage ? (
            <img
              src={resource.imageUrl!}
              alt={`Aperçu de ${resource.title}`}
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#EFE8DA] via-[#FAF6EE] to-[#E2D9C8] flex flex-col items-center justify-center px-4 text-center">
              <div className="w-10 h-10 rounded-xl border border-[#D4C7B2] bg-[#FAF6EE] flex items-center justify-center text-[#996C3E]">
                {resource.faviconUrl && !faviconFailed ? (
                  <img
                    src={resource.faviconUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setFaviconFailed(true)}
                    className="w-5 h-5 object-contain"
                  />
                ) : (
                  <Globe className="w-5 h-5" />
                )}
              </div>
              <p className="mt-2 font-mono text-xs text-[#5E544C] truncate max-w-full">
                {domain}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => onToggleFavorite(resource)}
            aria-label={
              resource.isFavorite
                ? `Retirer ${resource.title} des favoris`
                : `Ajouter ${resource.title} aux favoris`
            }
            className="absolute top-2.5 right-2.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#FAF6EE]/95 border border-[#E2D9C8] text-[#5E544C] hover:text-[#6D28D9] shadow-sm transition-colors cursor-pointer"
          >
            <Star
              className={`w-4 h-4 ${
                resource.isFavorite
                  ? 'fill-[#B48454] text-[#B48454]'
                  : 'text-[#5E544C]'
              }`}
            />
          </button>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-2 text-xs text-[#5E544C]">
            <span className="font-medium text-[#996C3E]">
              {resource.category}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Case {resource.position}
            </span>
            {showOrigin &&
              resource.notebookTitle &&
              resource.pageNumber !== undefined && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{resource.notebookTitle}</span>
                </>
              )}
          </div>

          <h3 className="mt-1.5 font-display text-lg font-semibold text-[#1F1A17] line-clamp-1">
            {resource.title}
          </h3>

          <p className="mt-1.5 text-sm text-[#5E544C] line-clamp-2 min-h-[2.5rem]">
            {resource.description ||
              'Ressource enregistrée sans description complémentaire.'}
          </p>

          <p className="mt-2 font-mono text-xs text-[#5E544C]/85 truncate">
            {domain}
          </p>
        </div>
      </div>

      <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-[#EFE8DA] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <a
            href={resource.url}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <span>Ouvrir</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          {showOrigin &&
            onOpenOrigin &&
            resource.notebookId &&
            resource.pageNumber && (
              <button
                type="button"
                onClick={() =>
                  onOpenOrigin(resource.notebookId!, resource.pageNumber!)
                }
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E2D9C8] bg-[#FAF6EE] hover:bg-[#EFE8DA] text-xs font-medium text-[#1F1A17] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#996C3E]" />
                <span>Feuille {resource.pageNumber}</span>
              </button>
            )}
        </div>

        {(onEdit || onDelete) && (
          <div className="flex items-center gap-1 shrink-0">
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(resource)}
                aria-label={`Modifier ${resource.title}`}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5E544C] hover:bg-[#EFE8DA] hover:text-[#1F1A17] transition-colors cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(resource)}
                aria-label={`Supprimer ${resource.title}`}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5E544C] hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
