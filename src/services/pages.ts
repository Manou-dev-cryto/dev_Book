import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, ResourceRow } from '../types/database.ts';
import { ServiceError } from './errors.ts';
import { toPageDetail, toResourceItem } from './mappers.ts';
import type { ResourceItem } from '../types/devbook.ts';

type Client = SupabaseClient<Database>;

async function toResourceItems(
  client: Client,
  userId: string,
  resourceRows: ResourceRow[]
): Promise<ResourceItem[]> {
  const resourceIds = resourceRows.map((resource) => resource.id);
  const { data: favorites, error } = resourceIds.length
    ? await client
        .from('favorites')
        .select('resource_id')
        .eq('user_id', userId)
        .in('resource_id', resourceIds)
    : { data: [], error: null };
  if (error) throw error;
  const favoriteIds = new Set(
    (favorites ?? []).map((favorite) => favorite.resource_id)
  );
  return resourceRows.map((resource) =>
    toResourceItem(resource, favoriteIds.has(resource.id))
  );
}

export async function createPage(
  client: Client,
  notebookId: string
) {
  const { data, error } = await client.rpc('create_page', {
    p_notebook_id: notebookId,
  });
  if (error) throw error;
  const page = data?.[0];
  if (!page) throw new ServiceError('Cahier introuvable.', 404);
  return toPageDetail(page);
}

export async function getPagesByNotebook(
  client: Client,
  notebookId: string,
  userId: string
) {
  const { data: pages, error: pagesError } = await client
    .from('pages')
    .select('*')
    .eq('notebook_id', notebookId)
    .order('page_number');
  if (pagesError) throw pagesError;
  const pageIds = (pages ?? []).map((page) => page.id);
  const { data: resources, error: resourcesError } = pageIds.length
    ? await client
        .from('resources')
        .select('*')
        .in('page_id', pageIds)
        .order('position')
    : { data: [], error: null };
  if (resourcesError) throw resourcesError;

  const resourcesByPage = new Map<string, typeof resources>();
  for (const resource of resources ?? []) {
    const pageResources = resourcesByPage.get(resource.page_id) ?? [];
    pageResources.push(resource);
    resourcesByPage.set(resource.page_id, pageResources);
  }
  const resourceIds = await toResourceItems(client, userId, resources ?? []);
  const resourceItemsById = new Map(
    resourceIds.map((resource) => [resource.id, resource])
  );
  return (pages ?? []).map((page) =>
    toPageDetail(
      page,
      (resourcesByPage.get(page.id) ?? []).flatMap((resource) => {
        const item = resourceItemsById.get(resource.id);
        return item ? [item] : [];
      })
    )
  );
}

export async function getPageById(
  client: Client,
  userId: string,
  pageId: string
) {
  const { data: page, error: pageError } = await client
    .from('pages')
    .select('*')
    .eq('id', pageId)
    .maybeSingle();
  if (pageError) throw pageError;
  if (!page) throw new ServiceError('Feuille introuvable.', 404);

  const { data: resources, error: resourcesError } = await client
    .from('resources')
    .select('*')
    .eq('page_id', pageId)
    .order('position');
  if (resourcesError) throw resourcesError;
  return toPageDetail(
    page,
    await toResourceItems(client, userId, resources ?? [])
  );
}

export async function deletePage(
  client: Client,
  pageId: string
): Promise<'deleted' | 'last_page' | 'not_found'> {
  const { data, error } = await client.rpc('delete_page', {
    p_page_id: pageId,
  });
  if (error) throw error;
  if (
    data !== 'deleted' &&
    data !== 'last_page' &&
    data !== 'not_found'
  ) {
    throw new ServiceError('Réponse inattendue lors de la suppression.', 500);
  }
  return data;
}
