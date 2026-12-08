import postgres from 'postgres';
import { Pool } from '@neondatabase/serverless';
import { count } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/neon-serverless';
import * as schema from '../src/db/schema.ts';
import {
  accounts,
  favorites,
  notebooks,
  pages,
  resources,
  users,
} from '../src/db/schema.ts';

interface SourceUser {
  id: string;
  email: string | null;
  encrypted_password: string | null;
  email_confirmed_at: Date | string | null;
  raw_user_meta_data: Record<string, unknown> | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface SourceProfile {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
}

interface SourceIdentity {
  user_id: string;
  provider: string;
  provider_account_id: string | null;
}

interface SourceNotebook {
  id: string;
  user_id: string;
  title: string;
  description: string;
  created_at: Date | string;
  updated_at: Date | string;
}

interface SourcePage {
  id: string;
  notebook_id: string;
  page_number: number;
  created_at: Date | string;
}

interface SourceResource {
  id: string;
  page_id: string;
  title: string;
  url: string;
  description: string;
  image_url: string | null;
  favicon_url: string | null;
  category: string;
  position: number;
  created_at: Date | string;
  updated_at: Date | string;
}

interface SourceFavorite {
  id: string;
  user_id: string;
  resource_id: string;
  created_at: Date | string;
}

function toDate(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Une date source est invalide; import annulé.');
  }
  return date;
}

function metadataString(
  metadata: Record<string, unknown> | null,
  ...keys: string[]
) {
  for (const key of keys) {
    const value = metadata?.[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

function batches<T>(rows: T[], size = 500) {
  const chunks: T[][] = [];
  for (let index = 0; index < rows.length; index += size) {
    chunks.push(rows.slice(index, index + size));
  }
  return chunks;
}

const sourceUrl = process.env.SOURCE_DATABASE_URL;
const targetUrl = process.env.DATABASE_URL;
const applyImport = process.argv.includes('--apply');

if (!sourceUrl || !targetUrl) {
  throw new Error(
    'SOURCE_DATABASE_URL et DATABASE_URL sont requis pour la migration.'
  );
}
if (
  applyImport &&
  process.env.CONFIRM_DATA_IMPORT !== 'devbook-supabase-to-neon'
) {
  throw new Error(
    'Pour écrire dans Neon, définir CONFIRM_DATA_IMPORT=devbook-supabase-to-neon.'
  );
}

const source = postgres(sourceUrl, { max: 1, ssl: 'require' });
const targetPool = new Pool({ connectionString: targetUrl });
const target = drizzle(targetPool, { schema });

try {
  const sourceData = await source.begin(
    'isolation level repeatable read read only',
    async (tx) => {
      const sourceUsers = await tx<SourceUser[]>`
        select id, email, encrypted_password, email_confirmed_at,
               raw_user_meta_data, created_at, updated_at
        from auth.users
        order by id
      `;
      const sourceProfiles = await tx<SourceProfile[]>`
        select id, display_name, avatar_url from public.profiles
      `;
      const sourceIdentities = await tx<SourceIdentity[]>`
        select user_id, provider,
               coalesce(identity_data->>'sub', provider_id) as provider_account_id
        from auth.identities
        where provider = 'google'
      `;
      const sourceNotebooks = await tx<SourceNotebook[]>`
        select id, user_id, title, description, created_at, updated_at
        from public.notebooks
      `;
      const sourcePages = await tx<SourcePage[]>`
        select id, notebook_id, page_number, created_at
        from public.pages
      `;
      const sourceResources = await tx<SourceResource[]>`
        select id, page_id, title, url, description, image_url, favicon_url,
               category, position, created_at, updated_at
        from public.resources
      `;
      const sourceFavorites = await tx<SourceFavorite[]>`
        select id, user_id, resource_id, created_at
        from public.favorites
      `;
      return {
        users: sourceUsers,
        profiles: sourceProfiles,
        identities: sourceIdentities,
        notebooks: sourceNotebooks,
        pages: sourcePages,
        resources: sourceResources,
        favorites: sourceFavorites,
      };
    }
  );

  const userIds = new Set(sourceData.users.map((user) => user.id));
  const notebookIds = new Set(sourceData.notebooks.map((notebook) => notebook.id));
  const pageIds = new Set(sourceData.pages.map((page) => page.id));
  const resourceIds = new Set(sourceData.resources.map((resource) => resource.id));

  const normalizedEmails = new Set<string>();
  const profileById = new Map(
    sourceData.profiles.map((profile) => [profile.id, profile])
  );
  const importedUsers = sourceData.users.map((user) => {
    if (!user.email) {
      throw new Error(`L’utilisateur source ${user.id} n’a pas d’e-mail.`);
    }
    const email = user.email.trim().toLowerCase();
    if (normalizedEmails.has(email)) {
      throw new Error(
        'Des adresses e-mail dupliquées après normalisation empêchent l’import.'
      );
    }
    normalizedEmails.add(email);
    const profile = profileById.get(user.id);
    return {
      id: user.id,
      email,
      name:
        metadataString(user.raw_user_meta_data, 'full_name', 'name') ??
        profile?.display_name ??
        null,
      emailVerified: user.email_confirmed_at
        ? toDate(user.email_confirmed_at)
        : null,
      image:
        metadataString(user.raw_user_meta_data, 'avatar_url', 'picture') ??
        profile?.avatar_url ??
        null,
      passwordHash: user.encrypted_password
        ? `bcrypt$${user.encrypted_password}`
        : null,
      createdAt: toDate(user.created_at),
      updatedAt: toDate(user.updated_at),
    };
  });

  for (const identity of sourceData.identities) {
    if (!userIds.has(identity.user_id) || !identity.provider_account_id) {
      throw new Error(
        'Une identité Google source ne peut pas être associée à un utilisateur.'
      );
    }
  }
  const identityKeys = new Set<string>();
  for (const identity of sourceData.identities) {
    const key = `${identity.provider}:${identity.provider_account_id}`;
    if (identityKeys.has(key)) {
      throw new Error('Une identité Google apparaît plusieurs fois dans la source.');
    }
    identityKeys.add(key);
  }
  for (const notebook of sourceData.notebooks) {
    if (!userIds.has(notebook.user_id)) {
      throw new Error('Un cahier source référence un utilisateur absent.');
    }
  }
  for (const page of sourceData.pages) {
    if (!notebookIds.has(page.notebook_id)) {
      throw new Error('Une feuille source référence un cahier absent.');
    }
  }
  for (const resource of sourceData.resources) {
    if (!pageIds.has(resource.page_id)) {
      throw new Error('Une ressource source référence une feuille absente.');
    }
  }
  for (const favorite of sourceData.favorites) {
    if (
      !userIds.has(favorite.user_id) ||
      !resourceIds.has(favorite.resource_id)
    ) {
      throw new Error('Un favori source référence une donnée absente.');
    }
  }

  const [userCount, accountCount, notebookCount, pageCount, resourceCount, favoriteCount] =
    await Promise.all([
      target.select({ total: count() }).from(users),
      target.select({ total: count() }).from(accounts),
      target.select({ total: count() }).from(notebooks),
      target.select({ total: count() }).from(pages),
      target.select({ total: count() }).from(resources),
      target.select({ total: count() }).from(favorites),
    ]);
  const targetCounts = [
    Number(userCount[0]?.total ?? 0),
    Number(accountCount[0]?.total ?? 0),
    Number(notebookCount[0]?.total ?? 0),
    Number(pageCount[0]?.total ?? 0),
    Number(resourceCount[0]?.total ?? 0),
    Number(favoriteCount[0]?.total ?? 0),
  ];
  if (targetCounts.some((total) => total > 0)) {
    throw new Error(
      'La base Neon cible n’est pas vide. Import annulé pour éviter tout écrasement.'
    );
  }

  const summary = {
    users: importedUsers.length,
    googleAccounts: sourceData.identities.length,
    notebooks: sourceData.notebooks.length,
    pages: sourceData.pages.length,
    resources: sourceData.resources.length,
    favorites: sourceData.favorites.length,
  };
  console.log('Données source validées :', summary);
  if (!applyImport) {
    console.log('Simulation uniquement : aucune donnée écrite dans Neon.');
  } else {
    await target.transaction(async (tx) => {
      for (const batch of batches(importedUsers)) {
        await tx.insert(users).values(batch);
      }
      for (const batch of batches(sourceData.identities)) {
        await tx.insert(accounts).values(
          batch.map((identity) => ({
            userId: identity.user_id,
            type: 'oidc',
            provider: 'google',
            providerAccountId: identity.provider_account_id!,
          }))
        );
      }
      for (const batch of batches(sourceData.notebooks)) {
        await tx.insert(notebooks).values(
          batch.map((notebook) => ({
            id: notebook.id,
            userId: notebook.user_id,
            title: notebook.title,
            description: notebook.description,
            createdAt: toDate(notebook.created_at),
            updatedAt: toDate(notebook.updated_at),
          }))
        );
      }
      for (const batch of batches(sourceData.pages)) {
        await tx.insert(pages).values(
          batch.map((page) => ({
            id: page.id,
            notebookId: page.notebook_id,
            pageNumber: page.page_number,
            createdAt: toDate(page.created_at),
          }))
        );
      }
      for (const batch of batches(sourceData.resources)) {
        await tx.insert(resources).values(
          batch.map((resource) => ({
            id: resource.id,
            pageId: resource.page_id,
            title: resource.title,
            url: resource.url,
            description: resource.description,
            imageUrl: resource.image_url,
            faviconUrl: resource.favicon_url,
            category: resource.category,
            position: resource.position,
            createdAt: toDate(resource.created_at),
            updatedAt: toDate(resource.updated_at),
          }))
        );
      }
      for (const batch of batches(sourceData.favorites)) {
        await tx.insert(favorites).values(
          batch.map((favorite) => ({
            id: favorite.id,
            userId: favorite.user_id,
            resourceId: favorite.resource_id,
            createdAt: toDate(favorite.created_at),
          }))
        );
      }
    });
    console.log(
      'Import terminé. Vérifier les comptes et les données dans Neon avant bascule.'
    );
  }
} finally {
  await Promise.all([source.end({ timeout: 5 }), targetPool.end()]);
}
