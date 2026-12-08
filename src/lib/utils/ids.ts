import { ApiError } from '../api/errors.ts';

export function parsePositiveId(value: string): number {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ApiError('Identifiant invalide.', 400);
  }
  return id;
}
