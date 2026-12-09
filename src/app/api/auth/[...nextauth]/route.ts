import type { NextRequest } from 'next/server';
import { getServerAuthConfigError } from '../../../../lib/auth/config.ts';

async function handle(request: NextRequest) {
  const configError = getServerAuthConfigError();
  if (configError) {
    const endpoint = new URL(request.url).pathname.split('/').at(-1);
    if (endpoint === 'session') return Response.json(null);
    if (endpoint === 'providers') return Response.json({});
    return Response.json(
      { error: 'Authentification temporairement indisponible.' },
      { status: 503 }
    );
  }

  const { handlers } = await import('../../../../auth.ts');
  return request.method === 'GET'
    ? handlers.GET(request)
    : handlers.POST(request);
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
