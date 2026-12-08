import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, ResourceRow } from '../types/database.ts';
import type {
  ResourceCreateInput,
  ResourceItem,
  ResourceUpdateInput,
} from '../types/devbook.ts';
import { ServiceError } from './errors.ts';
import { toResourceItem } from './mappers.ts';

type Client = SupabaseClient<Database>;

async function isFavorite(
  client: Client,
  userId: string,
  resourceId: string
): Promise<boolean> {
  const { data, error } = await client
    .from('favorites')
    .select('id')
    .eq('user_id', userId)
    .eq('resource_id', resourceId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function createResource(
  client: Client,
  pageId: string,
  input: ResourceCreateInput
): Promise<ResourceItem> {
  const { data, error } = await client
    .from('resources')
    .insert({
      page_id: pageId,
      title: input.title,
      url: input.url,
      description: input.description,
      image_url: input.imageUrl ?? null,
      favicon_url: input.faviconUrl ?? null,
      category: input.category,
      position: input.position,
    })
    .select('*')
    .single();
  if (error) throw error;
  return toResourceItem(data);
}

export async function getResourcesByPage(
  client: Client,
  pageId: string,
  userId: string
): Promise<ResourceItem[]> {
  const { data, error } = await client
    .from('resources')
    .select('*')
    .eq('page_id', pageId)
    .order('position');
  if (error) throw error;
  if (!data?.length) {
    const { data: page, error: pageError } = await client
      .from('pages')
      .select('id')
      .eq('id', pageId)
      .maybeSingle();
    if (pageError) throw pageError;
    if (!page) throw new ServiceError('Feuille introuvable.', 404);
    return [];
  }

  const resourceIds = data.map((resource) => resource.id);
  const { data: favorites, error: favoritesError } = await client
    .from('favorites')
    .select('resource_id')
    .eq('user_id', userId)
    .in('resource_id', resourceIds);
  if (favoritesError) throw favoritesError;
  const favoriteIds = new Set(
    (favorites ?? []).map((favorite) => favorite.resource_id)
  );
  return data.map((resource) =>
    toResourceItem(resource, favoriteIds.has(resource.id))
  );
}

export async function updateResource(
  client: Client,
  userId: string,
  resourceId: string,
  input: ResourceUpdateInput
): Promise<ResourceItem> {
  const { data, error } = await client
    .from('resources')
    .update({
      title: input.title,
      url: input.url,
      description: input.description,
      category: input.category,
      ...(input.position !== undefined && { position: input.position }),
      ...(input.imageUrl !== undefined && { image_url: input.imageUrl }),
      ...(input.faviconUrl !== undefined && { favicon_url: input.faviconUrl }),
    })
    .eq('id', resourceId)
    .select('*')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ServiceError('Ressource introuvable.', 404);
  return toResourceItem(data, await isFavorite(client, userId, resourceId));
}

export async function deleteResource(
  client: Client,
  resourceId: string
): Promise<string> {
  const { data, error } = await client
    .from('resources')
    .delete()
    .eq('id', resourceId)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ServiceError('Ressource introuvable.', 404);
  return data.id;
}

async function addOrigin(
  client: Client,
  userId: string,
  resources: ResourceRow[],
  favoriteIds: Set<string>
) {
  if (!resources.length) return [];
  const pageIds = [...new Set(resources.map((resource) => resource.page_id))];
  const { data: pages, error: pagesError } = await client
    .from('pages')
    .select('id, notebook_id, page_number')
    .in('id', pageIds);
  if (pagesError) throw pagesError;

  const notebookIds = [...new Set((pages ?? []).map((page) => page.notebook_id))];
  const { data: notebooks, error: notebooksError } = notebookIds.length
    ? await client
        .from('notebooks')
        .select('id, title')
        .eq('user_id', userId)
        .in('id', notebookIds)
    : { data: [], error: null };
  if (notebooksError) throw notebooksError;

  const pagesById = new Map((pages ?? []).map((page) => [page.id, page]));
  const notebooksById = new Map(
    (notebooks ?? []).map((notebook) => [notebook.id, notebook])
  );
  return resources.map((resource) => {
    const page = pagesById.get(resource.page_id);
    const notebook = page && notebooksById.get(page.notebook_id);
    const origin =
      page && notebook
        ? {
            notebookId: notebook.id,
            notebookTitle: notebook.title,
            pageNumber: page.page_number,
          }
        : undefined;
    return toResourceItem(
      resource,
      favoriteIds.has(resource.id),
      origin
    );
  });
}

export async function searchResources(
  client: Client,
  userId: string,
  query: string,
  category?: string
): Promise<ResourceItem[]> {
  const { data: notebooks, error: notebooksError } = await client
    .from('notebooks')
    .select('id')
    .eq('user_id', userId);
  if (notebooksError) throw notebooksError;
  if (!notebooks?.length) return [];

  const { data: pages, error: pagesError } = await client
    .from('pages')
    .select('id')
    .in('notebook_id', notebooks.map((notebook) => notebook.id));
  if (pagesError) throw pagesError;
  if (!pages?.length) return [];

  const normalizedQuery = query.trim().replace(/[%_\\]/g, '\\$&');
  const searchFields = normalizedQuery
    ? (['title', 'category', 'url', 'description'] as const)
    : ([undefined] as const);
  const resourceResults = await Promise.all(
    searchFields.map(async (field) => {
      let filteredQuery = client
        .from('resources')
        .select('*')
        .in('page_id', pages.map((page) => page.id));
      if (category && category !== 'Toutes') {
        filteredQuery = filteredQuery.eq('category', category);
      }
      if (field) {
        filteredQuery = filteredQuery.ilike(field, `%${normalizedQuery}%`);
      }
      const { data, error } = await filteredQuery
        .order('updated_at', { ascending: false })
        .limit(60);
      if (error) throw error;
      return data ?? [];
    })
  );
  const matchedResources = [
    ...new Map(
      resourceResults
        .flat()
        .map((resource) => [resource.id, resource] as const)
    ).values(),
  ]
    .sort((left, right) => right.updated_at.localeCompare(left.updated_at))
    .slice(0, 60);
  const resourceIds = matchedResources.map((resource) => resource.id);
  const { data: favorites, error: favoritesError } = resourceIds.length
    ? await client
        .from('favorites')
        .select('resource_id')
        .eq('user_id', userId)
        .in('resource_id', resourceIds)
    : { data: [], error: null };
  if (favoritesError) throw favoritesError;

  return addOrigin(
    client,
    userId,
    matchedResources,
    new Set((favorites ?? []).map((favorite) => favorite.resource_id))
  );
}

export async function getFavorites(
  client: Client,
  userId: string
): Promise<ResourceItem[]> {
  const { data: favorites, error: favoritesError } = await client
    .from('favorites')
    .select('resource_id')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (favoritesError) throw favoritesError;
  if (!favorites?.length) return [];

  const resourceIds = favorites.map((favorite) => favorite.resource_id);
  const { data: resources, error: resourcesError } = await client
    .from('resources')
    .select('*')
    .in('id', resourceIds);
  if (resourcesError) throw resourcesError;

  const orderedResources = new Map(
    (resources ?? []).map((resource) => [resource.id, resource])
  );
  return addOrigin(
    client,
    userId,
    resourceIds
      .map((id) => orderedResources.get(id))
      .filter((resource): resource is ResourceRow => resource !== undefined),
    new Set(resourceIds)
  );
}

export async function addFavorite(
  client: Client,
  userId: string,
  resourceId: string
): Promise<void> {
  const { data: resource, error: resourceError } = await client
    .from('resources')
    .select('id')
    .eq('id', resourceId)
    .maybeSingle();
  if (resourceError) throw resourceError;
  if (!resource) throw new ServiceError('Ressource introuvable.', 404);

  const { error } = await client.from('favorites').upsert(
    { user_id: userId, resource_id: resourceId },
    { onConflict: 'user_id,resource_id', ignoreDuplicates: true }
  );
  if (error) throw error;
}

export async function removeFavorite(
  client: Client,
  userId: string,
  resourceId: string
): Promise<void> {
  const { data: resource, error: resourceError } = await client
    .from('resources')
    .select('id')
    .eq('id', resourceId)
    .maybeSingle();
  if (resourceError) throw resourceError;
  if (!resource) throw new ServiceError('Ressource introuvable.', 404);

  const { error } = await client
    .from('favorites')
    .delete()
    .eq('user_id', userId)
    .eq('resource_id', resourceId);
  if (error) throw error;
}

export async function toggleFavorite(
  client: Client,
  userId: string,
  resourceId: string
): Promise<boolean> {
  const { data: resource, error: resourceError } = await client
    .from('resources')
    .select('id')
    .eq('id', resourceId)
    .maybeSingle();
  if (resourceError) throw resourceError;
  if (!resource) throw new ServiceError('Ressource introuvable.', 404);

  const favorite = await isFavorite(client, userId, resourceId);
  if (favorite) {
    await removeFavorite(client, userId, resourceId);
    return false;
  }

  await addFavorite(client, userId, resourceId);
  return true;
}
