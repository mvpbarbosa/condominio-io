import { type NextRequest, NextResponse } from 'next/server';
import { REFRESH_COOKIE } from '@/lib/session/config';
import { clearSession, writeSession } from '@/lib/session/cookies';
import { crossOriginRefused, isSameOrigin } from '@/lib/session/origin';
import { forwardedHeaders, postJson, type SessionTokens } from '@/lib/session/tokens';

// Login: a API devolve os tokens, e o navegador recebe só os cookies httpOnly.
export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isSameOrigin(request)) return crossOriginRefused();
  const credentials: unknown = await request.json().catch(() => ({}));

  const result = await postJson<SessionTokens>(
    '/auth/login',
    credentials,
    forwardedHeaders(request.headers),
  );
  if (!result.ok) return NextResponse.json(result.error ?? {}, { status: result.status });

  const response = NextResponse.json({ authenticated: true });
  writeSession(response, result.data);
  return response;
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  if (!isSameOrigin(request)) return crossOriginRefused();
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    // O logout local vale mesmo com a API fora do ar: a sessão da API vence sozinha.
    await postJson('/auth/logout', { refreshToken }, forwardedHeaders(request.headers)).catch(
      () => undefined,
    );
  }
  const response = new NextResponse(null, { status: 204 });
  clearSession(response);
  return response;
}
