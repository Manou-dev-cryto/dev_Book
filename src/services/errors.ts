export class ServiceError extends Error {
  constructor(
    message: string,
    readonly statusCode: number
  ) {
    super(message);
    this.name = 'ServiceError';
  }
}

export function isPostgresError(
  error: unknown
): error is {
  code: string;
  message?: string;
  details?: string;
  constraint?: string;
} {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  );
}
