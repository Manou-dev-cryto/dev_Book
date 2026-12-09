const REQUIRED_AUTH_VARIABLES = [
  'AUTH_SECRET',
  'AUTH_GOOGLE_ID',
  'AUTH_GOOGLE_SECRET',
] as const;

export type AuthEnvironment = Record<string, string | undefined>;

export interface AuthConfiguration {
  googleOAuthConfigured: boolean;
  missingVariables: (typeof REQUIRED_AUTH_VARIABLES)[number][];
}

export function getAuthConfiguration(
  environment: AuthEnvironment = process.env
): AuthConfiguration {
  const missingVariables = REQUIRED_AUTH_VARIABLES.filter(
    (name) => !environment[name]?.trim()
  );
  return {
    googleOAuthConfigured: missingVariables.length === 0,
    missingVariables,
  };
}

export function getServerAuthConfigError() {
  if (!process.env.DATABASE_URL) {
    return 'DATABASE_URL doit être configuré côté serveur.';
  }
  if (!process.env.AUTH_SECRET) {
    return 'AUTH_SECRET doit être configuré côté serveur.';
  }
  return null;
}
