import { z } from 'zod';

const emailSchema = z
  .string()
  .trim()
  .email('Entre une adresse e-mail valide.')
  .max(254)
  .transform((value) => value.toLowerCase());

export const passwordLoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Le mot de passe est requis.').max(128),
}).strict();

export const passwordRegistrationSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(12, 'Le mot de passe doit contenir au moins 12 caractères.')
    .max(128),
  displayName: z
    .string()
    .trim()
    .min(1, 'Le nom est requis.')
    .max(80),
}).strict();
