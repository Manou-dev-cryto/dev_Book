import { getCurrentUserId } from '../../../lib/auth/session.ts';
import { getServerAuthConfigError } from '../../../lib/auth/config.ts';
import {
  favoriteInputSchema,
  metadataRequestSchema,
  notebookInputSchema,
  resourceCreateSchema,
  resourceUpdateSchema,
  searchInputSchema,
  uuidSchema,
} from '../../../types/devbook.ts';
import { ServiceError, isPostgresError } from '../../../services/errors.ts';
import {
  createNotebook,
  deleteNotebook,
  getNotebookById,
  getNotebooks,
  updateNotebook,
} from '../../../services/notebooks.ts';
import {
  createPage,
  deletePage,
  getPageById,
  getPagesByNotebook,
} from '../../../services/pages.ts';
import {
  addFavorite,
  createResource,
  deleteResource,
  getFavorites,
  getResourcesByPage,
  removeFavorite,
  searchResources,
  toggleFavorite,
  updateResource,
} from '../../../services/resources.ts';
import { toNotebookSummary } from '../../../services/mappers.ts';
import { fetchSafeUrlMetadata } from '../../../server/ssrf.ts';
import { isSameOriginRequest } from '../../../lib/auth/origin.ts';

type RouteContext = { params: Promise<{ path: string[] }> };
type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

function ensureSameOrigin(request: Request) {
  if (!isSameOriginRequest(request)) {
    throw new ServiceError('Origine de requête invalide.', 403);
  }
}

function getId(value: string | undefined, label: string) {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) throw new ServiceError(`Identifiant ${label} invalide.`, 400);
  return parsed.data;
}

async function readJson(request: Request) {
  try {
    return await request.json();
  } catch {
    throw new ServiceError('Corps JSON invalide.', 400);
  }
}

async function handle(
  request: Request,
  method: Method,
  context: RouteContext
) {
  try {
    if (method !== 'GET') ensureSameOrigin(request);
    const configError = getServerAuthConfigError();
    if (configError) {
      return jsonError('Service temporairement indisponible.', 503);
    }
    const userId = await getCurrentUserId();
    if (!userId) return jsonError('Authentification requise.', 401);

    const { path } = await context.params;
    const [root, id, third] = path;
    const url = new URL(request.url);

    if (root === 'notebooks' && path.length === 1 && method === 'GET') {
      return Response.json(await getNotebooks(userId));
    }

    if (root === 'notebooks' && path.length === 1 && method === 'POST') {
      const parsed = notebookInputSchema.safeParse(await readJson(request));
      if (!parsed.success) {
        return jsonError(
          parsed.error.issues[0]?.message ?? 'Données de cahier invalides.',
          400
        );
      }
      const notebook = await createNotebook(userId, parsed.data);
      return Response.json(toNotebookSummary(notebook, 1, 0), { status: 201 });
    }

    if (root === 'notebooks' && id && path.length === 2) {
      const notebookId = getId(id, 'de cahier');
      if (method === 'GET') {
        return Response.json(await getNotebookById(userId, notebookId));
      }
      if (method === 'PATCH') {
        const parsed = notebookInputSchema.safeParse(await readJson(request));
        if (!parsed.success) {
          return jsonError(
            parsed.error.issues[0]?.message ?? 'Données de cahier invalides.',
            400
          );
        }
        const notebook = await updateNotebook(userId, notebookId, parsed.data);
        const detail = await getNotebookById(userId, notebookId);
        return Response.json(
          toNotebookSummary(
            notebook,
            detail.pages.length,
            detail.pages.reduce((total, page) => total + page.resources.length, 0)
          )
        );
      }
      if (method === 'DELETE') {
        return Response.json({
          deletedId: await deleteNotebook(userId, notebookId),
        });
      }
    }

    if (root === 'notebooks' && id && third === 'pages') {
      const notebookId = getId(id, 'de cahier');
      if (path.length === 3 && method === 'GET') {
        return Response.json(await getPagesByNotebook(userId, notebookId));
      }
      if (path.length === 3 && method === 'POST') {
        return Response.json(await createPage(userId, notebookId), {
          status: 201,
        });
      }
    }

    if (root === 'pages' && id) {
      const pageId = getId(id, 'de feuille');
      if (path.length === 2 && method === 'GET') {
        return Response.json(await getPageById(userId, pageId));
      }
      if (path.length === 2 && method === 'DELETE') {
        const result = await deletePage(userId, pageId);
        if (result === 'not_found') {
          return jsonError('Feuille introuvable.', 404);
        }
        if (result === 'last_page') {
          return jsonError('Un cahier doit conserver au moins une feuille.', 409);
        }
        return Response.json({ deletedId: pageId });
      }
      if (third === 'resources' && path.length === 3) {
        if (method === 'GET') {
          return Response.json(await getResourcesByPage(userId, pageId));
        }
        if (method === 'POST') {
          const parsed = resourceCreateSchema.safeParse(
            await readJson(request)
          );
          if (!parsed.success) {
            return jsonError(
              parsed.error.issues[0]?.message ?? 'Données de ressource invalides.',
              400
            );
          }
          return Response.json(
            await createResource(userId, pageId, parsed.data),
            { status: 201 }
          );
        }
      }
    }

    if (root === 'resources' && id) {
      const resourceId = getId(id, 'de ressource');
      if (third === 'favorite' && path.length === 3 && method === 'POST') {
        return Response.json({
          isFavorite: await toggleFavorite(userId, resourceId),
        });
      }
      if (path.length === 2 && method === 'PATCH') {
        const parsed = resourceUpdateSchema.safeParse(
          await readJson(request)
        );
        if (!parsed.success) {
          return jsonError(
            parsed.error.issues[0]?.message ?? 'Données de ressource invalides.',
            400
          );
        }
        return Response.json(
          await updateResource(userId, resourceId, parsed.data)
        );
      }
      if (path.length === 2 && method === 'DELETE') {
        return Response.json({
          deletedId: await deleteResource(userId, resourceId),
        });
      }
    }

    if (root === 'favorites' && path.length === 1 && method === 'GET') {
      return Response.json(await getFavorites(userId));
    }
    if (root === 'favorites' && path.length === 1 && method === 'POST') {
      const parsed = favoriteInputSchema.safeParse(await readJson(request));
      if (!parsed.success) {
        return jsonError(
          parsed.error.issues[0]?.message ?? 'Ressource invalide.',
          400
        );
      }
      await addFavorite(userId, parsed.data.resourceId);
      return new Response(null, { status: 204 });
    }
    if (root === 'favorites' && id && path.length === 2 && method === 'DELETE') {
      await removeFavorite(userId, getId(id, 'de ressource'));
      return new Response(null, { status: 204 });
    }

    if (root === 'search' && path.length === 1 && method === 'GET') {
      const parsed = searchInputSchema.safeParse({
        query: url.searchParams.get('q') ?? '',
        category: url.searchParams.get('category') ?? undefined,
      });
      if (!parsed.success) {
        return jsonError(
          parsed.error.issues[0]?.message ?? 'Filtres de recherche invalides.',
          400
        );
      }
      return Response.json(
        await searchResources(userId, parsed.data.query, parsed.data.category)
      );
    }

    if (root === 'metadata' && path.length === 1 && method === 'POST') {
      const parsed = metadataRequestSchema.safeParse(await readJson(request));
      if (!parsed.success) {
        return jsonError(parsed.error.issues[0]?.message ?? 'URL invalide.', 400);
      }
      try {
        return Response.json(await fetchSafeUrlMetadata(parsed.data.url));
      } catch (error) {
        return jsonError(
          error instanceof Error ? error.message : 'URL non autorisée.',
          400
        );
      }
    }

    return jsonError('Route introuvable.', 404);
  } catch (error) {
    // TODO(error-handling): Centralize safe API errors, status mapping, and redacted diagnostics.
    if (error instanceof ServiceError) {
      return jsonError(error.message, error.statusCode);
    }
    if (isPostgresError(error)) {
      if (error.code === '23505') {
        if (error.constraint === 'resources_page_position_unique') {
          return jsonError(
            'Cet emplacement est déjà occupé sur cette feuille.',
            409
          );
        }
        return jsonError(
          'Cette opération entre en conflit avec une donnée existante.',
          409
        );
      }
      if (error.code === '23514' || error.code === '22P02') {
        return jsonError('Les données fournies sont invalides.', 400);
      }
    }
    console.error('Unhandled API error:', error);
    return jsonError('Une erreur serveur est survenue.', 500);
  }
}

export async function GET(request: Request, context: RouteContext) {
  return handle(request, 'GET', context);
}

export async function POST(request: Request, context: RouteContext) {
  return handle(request, 'POST', context);
}

export async function PATCH(request: Request, context: RouteContext) {
  return handle(request, 'PATCH', context);
}

export async function DELETE(request: Request, context: RouteContext) {
  return handle(request, 'DELETE', context);
}
