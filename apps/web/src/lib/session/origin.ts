import { NextResponse } from 'next/server';

// Defesa em profundidade além do SameSite: escrita só aceita requisição vinda da própria origem.
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function crossOriginRefused(): NextResponse {
  return NextResponse.json(
    { code: 'FORBIDDEN', message: 'Cross-origin request refused' },
    { status: 403 },
  );
}
