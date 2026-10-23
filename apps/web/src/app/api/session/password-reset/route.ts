import { type NextRequest, NextResponse } from 'next/server';
import { crossOriginRefused, isSameOrigin } from '@/lib/session/origin';
import { forwardedHeaders, postJson } from '@/lib/session/tokens';

// Pedido de recuperação de acesso: a API responde 202 exista a conta ou não (ADR-0028).
export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isSameOrigin(request)) return crossOriginRefused();
  const body = (await request.json().catch(() => ({}))) as { email?: unknown };

  const result = await postJson(
    '/auth/password-reset',
    { email: body.email },
    forwardedHeaders(request.headers),
  );
  if (!result.ok) return NextResponse.json(result.error ?? {}, { status: result.status });
  return new NextResponse(null, { status: 202 });
}
