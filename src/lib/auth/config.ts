export function getServerAuthConfigError() {
  if (!process.env.DATABASE_URL) {
    return 'DATABASE_URL doit être configuré côté serveur.';
  }
  if (!process.env.AUTH_SECRET) {
    return 'AUTH_SECRET doit être configuré côté serveur.';
  }
  return null;
}
