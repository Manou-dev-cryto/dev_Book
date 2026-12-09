import { z } from 'zod';

export const RESOURCE_CATEGORIES = [
  'Projet',
  'Site web',
  'Application',
  'Outil dev',
  'Documentation',
  'Autre',
] as const;

export type ResourceCategory = (typeof RESOURCE_CATEGORIES)[number];

export const notebookInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Le titre du cahier est requis.')
    .max(80, 'Le titre ne doit pas dépasser 80 caractères.'),
  description: z
    .string()
    .trim()
    .max(280, 'La description ne doit pas dépasser 280 caractères.')
    .optional()
    .default(''),
}).strict();

export type NotebookInput = z.infer<typeof notebookInputSchema>;

export const resourceUrlSchema = z
  .string()
  .trim()
  .max(2048, 'URL trop longue.')
  .url('Entre une URL valide (ex: https://react.dev).')
  .refine((value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      !url.username &&
      !url.password
    );
  }, 'Seules les URLs HTTP(S) sans identifiants sont autorisées.');

export const resourceCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Le titre de la ressource est requis.')
    .max(120, 'Le titre ne doit pas dépasser 120 caractères.'),
  url: resourceUrlSchema,
  description: z
    .string()
    .trim()
    .max(320, 'La description ne doit pas dépasser 320 caractères.')
    .optional()
    .default(''),
  category: z.enum(RESOURCE_CATEGORIES),
  position: z
    .number()
    .int()
    .min(1, 'La position doit être comprise entre 1 et 6.')
    .max(6, 'La position doit être comprise entre 1 et 6.'),
  imageUrl: resourceUrlSchema.nullable().optional(),
  faviconUrl: resourceUrlSchema.nullable().optional(),
}).strict();

export type ResourceCreateInput = z.infer<typeof resourceCreateSchema>;

export const resourceUpdateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Le titre de la ressource est requis.')
    .max(120, 'Le titre ne doit pas dépasser 120 caractères.'),
  url: resourceUrlSchema,
  description: z
    .string()
    .trim()
    .max(320, 'La description ne doit pas dépasser 320 caractères.')
    .optional()
    .default(''),
  category: z.enum(RESOURCE_CATEGORIES),
  position: z
    .number()
    .int()
    .min(1, 'La position doit être comprise entre 1 et 6.')
    .max(6, 'La position doit être comprise entre 1 et 6.')
    .optional(),
  imageUrl: resourceUrlSchema.nullable().optional(),
  faviconUrl: resourceUrlSchema.nullable().optional(),
}).strict();

export type ResourceUpdateInput = z.infer<typeof resourceUpdateSchema>;

export const metadataRequestSchema = z.object({
  url: resourceUrlSchema,
});

export const uuidSchema = z.string().uuid('Identifiant invalide.');
export const favoriteInputSchema = z.object({
  resourceId: uuidSchema,
}).strict();
export const searchInputSchema = z.object({
  query: z.string().trim().max(120).optional().default(''),
  category: z.enum(['Toutes', ...RESOURCE_CATEGORIES]).optional(),
}).strict();

export interface NotebookSummary {
  id: string;
  title: string;
  description: string;
  pageCount: number;
  resourceCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceItem {
  id: string;
  pageId: string;
  title: string;
  url: string;
  description: string;
  imageUrl: string | null;
  faviconUrl: string | null;
  category: ResourceCategory;
  position: number;
  isFavorite: boolean;
  notebookId?: string;
  notebookTitle?: string;
  pageNumber?: number;
  createdAt: string;
  updatedAt: string;
}

export interface PageDetail {
  id: string;
  notebookId: string;
  pageNumber: number;
  createdAt: string;
  resources: ResourceItem[];
}

export interface NotebookDetail {
  id: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  pages: PageDetail[];
}

export interface UrlMetadataPreview {
  url: string;
  title: string;
  description: string;
  imageUrl: string | null;
  faviconUrl: string | null;
  fetchedSuccessfully: boolean;
  warning?: string;
}
