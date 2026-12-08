import {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  metadataRequestSchema,
  favoriteInputSchema,
  notebookInputSchema,
  resourceCreateSchema,
  resourceUpdateSchema,
  searchInputSchema,
  uuidSchema,
} from '../types/devbook.ts';
import { ServiceError, isPostgresError } from '../services/errors.ts';
import {
  createNotebook,
  deleteNotebook,
  getNotebookById,
  getNotebooks,
  updateNotebook,
} from '../services/notebooks.ts';
import {
  createPage,
  deletePage,
  getPageById,
  getPagesByNotebook,
} from '../services/pages.ts';
import {
  createResource,
  addFavorite,
  deleteResource,
  getFavorites,
  getResourcesByPage,
  searchResources,
  toggleFavorite,
  removeFavorite,
  updateResource,
} from '../services/resources.ts';
import { toNotebookSummary } from '../services/mappers.ts';
import { fetchSafeUrlMetadata } from './ssrf.ts';

export const apiRouter = Router();

apiRouter.use(requireAuth);

function asyncRoute(
  handler: (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    void handler(req as AuthRequest, res, next).catch(next);
  };
}

function getAuthContext(req: AuthRequest) {
  if (!req.user || !req.supabase) {
    throw new ServiceError('Authentification requise.', 401);
  }
  return { client: req.supabase, userId: req.user.id };
}

function parseUuid(value: string | string[] | undefined): string | null {
  if (typeof value !== 'string') return null;
  const parsed = uuidSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function apiErrorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
) {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof ServiceError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  if (isPostgresError(error)) {
    if (error.code === '23505') {
      const message =
        error.message?.includes('resources_page_position_key') ||
        error.message?.includes('resources_page_position_idx')
          ? 'Cet emplacement est déjà occupé sur cette feuille.'
          : 'Cette opération entre en conflit avec une donnée existante.';
      res.status(409).json({ error: message });
      return;
    }
    if (error.code === '23514' || error.code === '22P02') {
      res.status(400).json({ error: 'Les données fournies sont invalides.' });
      return;
    }
    if (error.code === '42501' || error.code === 'P0002') {
      res.status(404).json({ error: 'Ressource introuvable.' });
      return;
    }
  }

  console.error('Unhandled API error:', error);
  res.status(500).json({ error: 'Une erreur serveur est survenue.' });
}

apiRouter.get(
  '/me',
  asyncRoute(async (req, res) => {
    const { userId } = getAuthContext(req);
    const user = req.user!;
    res.json({
      id: userId,
      email: user.email ?? null,
      displayName:
        user.user_metadata?.full_name ?? user.user_metadata?.name ?? null,
      avatarUrl: user.user_metadata?.avatar_url ?? null,
    });
  })
);

apiRouter.get(
  '/notebooks',
  asyncRoute(async (req, res) => {
    const { client, userId } = getAuthContext(req);
    res.json(await getNotebooks(client, userId));
  })
);

apiRouter.post(
  '/notebooks',
  asyncRoute(async (req, res) => {
    const parsed = notebookInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Données de cahier invalides.',
      });
      return;
    }
    const { client } = getAuthContext(req);
    const notebook = await createNotebook(client, parsed.data);
    res.status(201).json(toNotebookSummary(notebook, 1, 0));
  })
);

apiRouter.get(
  '/notebooks/:id',
  asyncRoute(async (req, res) => {
    const notebookId = parseUuid(req.params.id);
    if (!notebookId) {
      res.status(400).json({ error: 'Identifiant de cahier invalide.' });
      return;
    }
    const { client, userId } = getAuthContext(req);
    res.json(await getNotebookById(client, userId, notebookId));
  })
);

apiRouter.patch(
  '/notebooks/:id',
  asyncRoute(async (req, res) => {
    const notebookId = parseUuid(req.params.id);
    if (!notebookId) {
      res.status(400).json({ error: 'Identifiant de cahier invalide.' });
      return;
    }
    const parsed = notebookInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Données de cahier invalides.',
      });
      return;
    }
    const { client, userId } = getAuthContext(req);
    const notebook = await updateNotebook(
      client,
      userId,
      notebookId,
      parsed.data
    );
    const detail = await getNotebookById(client, userId, notebookId);
    res.json(
      toNotebookSummary(
        notebook,
        detail.pages.length,
        detail.pages.reduce((count, page) => count + page.resources.length, 0)
      )
    );
  })
);

apiRouter.delete(
  '/notebooks/:id',
  asyncRoute(async (req, res) => {
    const notebookId = parseUuid(req.params.id);
    if (!notebookId) {
      res.status(400).json({ error: 'Identifiant de cahier invalide.' });
      return;
    }
    const { client, userId } = getAuthContext(req);
    const deletedId = await deleteNotebook(client, userId, notebookId);
    res.json({ deletedId });
  })
);

apiRouter.get(
  '/notebooks/:id/pages',
  asyncRoute(async (req, res) => {
    const notebookId = parseUuid(req.params.id);
    if (!notebookId) {
      res.status(400).json({ error: 'Identifiant de cahier invalide.' });
      return;
    }
    const { client, userId } = getAuthContext(req);
    const { data: notebook, error } = await client
      .from('notebooks')
      .select('id')
      .eq('id', notebookId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    if (!notebook) {
      res.status(404).json({ error: 'Cahier introuvable.' });
      return;
    }
    res.json(await getPagesByNotebook(client, notebookId, userId));
  })
);

apiRouter.post(
  '/notebooks/:id/pages',
  asyncRoute(async (req, res) => {
    const notebookId = parseUuid(req.params.id);
    if (!notebookId) {
      res.status(400).json({ error: 'Identifiant de cahier invalide.' });
      return;
    }
    const { client } = getAuthContext(req);
    res.status(201).json(await createPage(client, notebookId));
  })
);

apiRouter.get(
  '/pages/:pageId',
  asyncRoute(async (req, res) => {
    const pageId = parseUuid(req.params.pageId);
    if (!pageId) {
      res.status(400).json({ error: 'Identifiant de feuille invalide.' });
      return;
    }
    const { client, userId } = getAuthContext(req);
    res.json(await getPageById(client, userId, pageId));
  })
);

apiRouter.delete(
  '/pages/:pageId',
  asyncRoute(async (req, res) => {
    const pageId = parseUuid(req.params.pageId);
    if (!pageId) {
      res.status(400).json({ error: 'Identifiant de feuille invalide.' });
      return;
    }
    const { client } = getAuthContext(req);
    const result = await deletePage(client, pageId);
    if (result === 'not_found') {
      res.status(404).json({ error: 'Feuille introuvable.' });
      return;
    }
    if (result === 'last_page') {
      res.status(409).json({
        error: 'Un cahier doit conserver au moins une feuille.',
      });
      return;
    }
    res.json({ deletedId: pageId });
  })
);

apiRouter.get(
  '/pages/:pageId/resources',
  asyncRoute(async (req, res) => {
    const pageId = parseUuid(req.params.pageId);
    if (!pageId) {
      res.status(400).json({ error: 'Identifiant de feuille invalide.' });
      return;
    }
    const { client, userId } = getAuthContext(req);
    res.json(await getResourcesByPage(client, pageId, userId));
  })
);

apiRouter.post(
  '/pages/:pageId/resources',
  asyncRoute(async (req, res) => {
    const pageId = parseUuid(req.params.pageId);
    if (!pageId) {
      res.status(400).json({ error: 'Identifiant de feuille invalide.' });
      return;
    }
    const parsed = resourceCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          parsed.error.issues[0]?.message ?? 'Données de ressource invalides.',
      });
      return;
    }
    const { client } = getAuthContext(req);
    res.status(201).json(
      await createResource(client, pageId, parsed.data)
    );
  })
);

apiRouter.patch(
  '/resources/:id',
  asyncRoute(async (req, res) => {
    const resourceId = parseUuid(req.params.id);
    if (!resourceId) {
      res.status(400).json({ error: 'Identifiant de ressource invalide.' });
      return;
    }
    const parsed = resourceUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          parsed.error.issues[0]?.message ?? 'Données de ressource invalides.',
      });
      return;
    }
    const { client, userId } = getAuthContext(req);
    res.json(
      await updateResource(client, userId, resourceId, parsed.data)
    );
  })
);

apiRouter.delete(
  '/resources/:id',
  asyncRoute(async (req, res) => {
    const resourceId = parseUuid(req.params.id);
    if (!resourceId) {
      res.status(400).json({ error: 'Identifiant de ressource invalide.' });
      return;
    }
    const { client } = getAuthContext(req);
    const deletedId = await deleteResource(client, resourceId);
    res.json({ deletedId });
  })
);

apiRouter.post(
  '/favorites',
  asyncRoute(async (req, res) => {
    const parsed = favoriteInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Ressource invalide.',
      });
      return;
    }
    const { client, userId } = getAuthContext(req);
    await addFavorite(client, userId, parsed.data.resourceId);
    res.status(204).end();
  })
);

apiRouter.delete(
  '/favorites/:resourceId',
  asyncRoute(async (req, res) => {
    const resourceId = parseUuid(req.params.resourceId);
    if (!resourceId) {
      res.status(400).json({ error: 'Identifiant de ressource invalide.' });
      return;
    }
    const { client, userId } = getAuthContext(req);
    await removeFavorite(client, userId, resourceId);
    res.status(204).end();
  })
);

apiRouter.post(
  '/resources/:id/favorite',
  asyncRoute(async (req, res) => {
    const resourceId = parseUuid(req.params.id);
    if (!resourceId) {
      res.status(400).json({ error: 'Identifiant de ressource invalide.' });
      return;
    }
    const { client, userId } = getAuthContext(req);
    res.json({
      isFavorite: await toggleFavorite(client, userId, resourceId),
    });
  })
);

apiRouter.get(
  '/favorites',
  asyncRoute(async (req, res) => {
    const { client, userId } = getAuthContext(req);
    res.json(await getFavorites(client, userId));
  })
);

apiRouter.get(
  '/search',
  asyncRoute(async (req, res) => {
    const { client, userId } = getAuthContext(req);
    const parsed = searchInputSchema.safeParse({
      query: req.query.q,
      category: req.query.category,
    });
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Filtres de recherche invalides.',
      });
      return;
    }
    res.json(
      await searchResources(
        client,
        userId,
        parsed.data.query,
        parsed.data.category
      )
    );
  })
);

apiRouter.post(
  '/metadata',
  asyncRoute(async (req, res) => {
    const parsed = metadataRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'URL invalide.',
      });
      return;
    }
    try {
      res.json(await fetchSafeUrlMetadata(parsed.data.url));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'URL non autorisée.';
      res.status(400).json({ error: message });
    }
  })
);

apiRouter.use(apiErrorHandler);
