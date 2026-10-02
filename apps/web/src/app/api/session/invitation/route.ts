import { type NextRequest, NextResponse } from 'next/server';
import { writeSession } from '@/lib/session/cookies';
import { crossOriginRefused, isSameOrigin } from '@/lib/session/origin';
import { forwardedHeaders, postJson, type SessionTokens } from '@/lib/session/tokens';

interface AcceptBody {
  token?: unknown;
  password?: unknown;
}

// Primeiro acesso: aceitar o convite define a senha e já abre a sessão, como o login.
export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isSameOrigin(request)) return crossOriginRefused();
  const body = (await request.json().catch(() => ({}))) as AcceptBody;
  if (typeof body.token !== 'string' || body.token.length === 0) {
    return NextResponse.json(
      { code: 'INVITATION_INVALID', message: 'Invitation is invalid' },
      { status: 400 },
    );
  }

  const result = await postJson<SessionTokens>(
    `/invitations/${encodeURIComponent(body.token)}/accept`,
    { password: body.password },
    forwardedHeaders(request.headers),
  );
  if (!result.ok) return NextResponse.json(result.error ?? {}, { status: result.status });

  const response = NextResponse.json({ authenticated: true });
  writeSession(response, result.data);
  return response;
}
