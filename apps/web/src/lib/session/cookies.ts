import type { NextResponse } from 'next/server';
import { ACCESS_COOKIE, REFRESH_COOKIE, secureCookies, SESSION_COOKIE } from './config';
import type { SessionTokens } from './tokens';

// O access token sai um pouco antes de vencer, para o proxy renovar em vez de mandar um token que
// venceria no caminho.
const ACCESS_MARGIN_SECONDS = 30;

// Os tokens ficam em cookies httpOnly só para as rotas /api do próprio Next: o JavaScript da página
// nunca os lê (ADR-0023).
export function writeSession(response: NextResponse, tokens: SessionTokens): void {
  const secure = secureCookies();
  const refreshMaxAge = Math.max(
    0,
    Math.floor((new Date(tokens.refreshTokenExpiresAt).getTime() - Date.now()) / 1000),
  );
  const base = { httpOnly: true, sameSite: 'lax' as const, secure };
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    ...base,
    path: '/api',
    maxAge: Math.max(0, tokens.accessTokenExpiresInSeconds - ACCESS_MARGIN_SECONDS),
  });
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    ...base,
    path: '/api',
    maxAge: refreshMaxAge,
  });
  response.cookies.set(SESSION_COOKIE, '1', { ...base, path: '/', maxAge: refreshMaxAge });
}

export function clearSession(response: NextResponse): void {
  const base = { httpOnly: true, sameSite: 'lax' as const, secure: secureCookies(), maxAge: 0 };
  response.cookies.set(ACCESS_COOKIE, '', { ...base, path: '/api' });
  response.cookies.set(REFRESH_COOKIE, '', { ...base, path: '/api' });
  response.cookies.set(SESSION_COOKIE, '', { ...base, path: '/' });
}
