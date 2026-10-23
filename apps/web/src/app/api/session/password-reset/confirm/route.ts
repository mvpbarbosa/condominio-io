import { type NextRequest, NextResponse } from 'next/server';
import { writeSession } from '@/lib/session/cookies';
import { crossOriginRefused, isSameOrigin } from '@/lib/session/origin';
import { forwardedHeaders, postJson, type SessionTokens } from '@/lib/session/tokens';

interface ConfirmBody {
  token?: unknown;
  password?: unknown;
}

// Senha nova pelo link do email: como o aceite do convite, já abre a sessão.
export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isSameOrigin(request)) return crossOriginRefused();
  const body = (await request.json().catch(() => ({}))) as ConfirmBody;
  if (typeof body.token !== 'string' || body.token.length === 0) {
    return NextResponse.json(
      { code: 'PASSWORD_RESET_INVALID', message: 'Password reset link is invalid or expired' },
      { status: 400 },
    );
  }

  const result = await postJson<SessionTokens>(
    '/auth/password-reset/confirm',
    { token: body.token, password: body.password },
    forwardedHeaders(request.headers),
  );
  if (!result.ok) return NextResponse.json(result.error ?? {}, { status: result.status });

  const response = NextResponse.json({ authenticated: true });
  writeSession(response, result.data);
  return response;
}
