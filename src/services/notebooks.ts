import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, NotebookRow } from '../types/database.ts';
import type { NotebookInput } from '../types/devbook.ts';
import { ServiceError } from './errors.ts';
import {
  toNotebookDetail,
  toNotebookSummary,
  toPageDetail,
  toResourceItem,
} from './mappers.ts';

type Client = SupabaseClient<Database>;

export async function createNotebook(
  client: Client,
  input: NotebookInput
): Promise<NotebookRow> {
  const { data, error } = await client.rpc('create_notebook', {
    p_title: input.title,
    p_description: input.description,
  });
  if (error) throw error;
  const notebook = data?.[0];
  if (!notebook) {
    throw new ServiceError('Impossible de créer le cahier.', 500);
  }
  return notebook;
}

export async function getNotebooks(
  client: Client,
  userId: string
) {
  const { data: notebooks, error: notebooksError } = await client
    .from('notebooks')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });
  if (notebooksError) throw notebooksError;
  if (!notebooks?.length) return [];

  const notebookIds = notebooks.map((notebook) => notebook.id);
  const { data: pages, error: pagesError } = await client
    .from('pages')
    .select('id, notebook_id')
    .in('notebook_id', notebookIds);
  if (pagesError) throw pagesError;

  const pageIds = (pages ?? []).map((page) => page.id);
  const { data: resources, error: resourcesError } = pageIds.length
    ? await client.from('resources').select('page_id').in('page_id', pageIds)
    : { data: [], error: null };
  if (resourcesError) throw resourcesError;

  const pageCountByNotebook = new Map<string, number>();
  const resourceCountByNotebook = new Map<string, number>();
  const notebookIdByPageId = new Map(
    (pages ?? []).map((page) => [page.id, page.notebook_id])
  );

  for (const page of pages ?? []) {
    pageCountByNotebook.set(
      page.notebook_id,
      (pageCountByNotebook.get(page.notebook_id) ?? 0) + 1
    );
  }
  for (const resource of resources ?? []) {
    const notebookId = notebookIdByPageId.get(resource.page_id);
    if (notebookId) {
      resourceCountByNotebook.set(
        notebookId,
        (resourceCountByNotebook.get(notebookId) ?? 0) + 1
      );
    }
  }

  return notebooks.map((notebook) =>
    toNotebookSummary(
      notebook,
      pageCountByNotebook.get(notebook.id) ?? 0,
      resourceCountByNotebook.get(notebook.id) ?? 0
    )
  );
}

export async function getNotebookById(
  client: Client,
  userId: string,
  notebookId: string
) {
  const { data: notebook, error: notebookError } = await client
    .from('notebooks')
    .select('*')
    .eq('id', notebookId)
    .eq('user_id', userId)
    .maybeSingle();
  if (notebookError) throw notebookError;
  if (!notebook) throw new ServiceError('Cahier introuvable.', 404);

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

  const resourceIds = (resources ?? []).map((resource) => resource.id);
  const { data: favorites, error: favoritesError } =
    resourceIds.length > 0
      ? await client
          .from('favorites')
          .select('resource_id')
          .eq('user_id', userId)
          .in('resource_id', resourceIds)
      : { data: [], error: null };
  if (favoritesError) throw favoritesError;

  const favoriteIds = new Set(
    (favorites ?? []).map((favorite) => favorite.resource_id)
  );
  const resourcesByPage = new Map<string, typeof resources>();
  for (const resource of resources ?? []) {
    const pageResources = resourcesByPage.get(resource.page_id) ?? [];
    pageResources.push(resource);
    resourcesByPage.set(resource.page_id, pageResources);
  }

  return toNotebookDetail(
    notebook,
    (pages ?? []).map((page) =>
      toPageDetail(
        page,
        (resourcesByPage.get(page.id) ?? []).map((resource) =>
          toResourceItem(resource, favoriteIds.has(resource.id))
        )
      )
    )
  );
}

export async function updateNotebook(
  client: Client,
  userId: string,
  notebookId: string,
  input: NotebookInput
): Promise<NotebookRow> {
  const { data, error } = await client
    .from('notebooks')
    .update({ title: input.title, description: input.description })
    .eq('id', notebookId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ServiceError('Cahier introuvable.', 404);
  return data;
}

export async function deleteNotebook(
  client: Client,
  userId: string,
  notebookId: string
): Promise<string> {
  const { data, error } = await client
    .from('notebooks')
    .delete()
    .eq('id', notebookId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ServiceError('Cahier introuvable.', 404);
  return data.id;
}
