import { type NextRequest, NextResponse } from 'next/server';
import { ACCESS_COOKIE, apiBaseUrl, REFRESH_COOKIE } from '@/lib/session/config';
import { clearSession, writeSession } from '@/lib/session/cookies';
import { crossOriginRefused, isSameOrigin } from '@/lib/session/origin';
import {
  type ApiResult,
  apiUnavailableResponse,
  forwardedHeaders,
  refreshSession,
  type SessionTokens,
} from '@/lib/session/tokens';

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

const FORWARDED_REQUEST_HEADERS = ['content-type', 'accept', 'x-condominium-id'];
const FORWARDED_RESPONSE_HEADERS = ['content-type', 'x-request-id'];
const READ_METHODS = new Set(['GET', 'HEAD']);

function unauthenticated(error?: unknown): NextResponse {
  const response = NextResponse.json(
    error ?? { code: 'SESSION_INVALID', message: 'Session is invalid or expired' },
    { status: 401 },
  );
  clearSession(response);
  return response;
}

// Renovação recusada encerra a sessão; API fora do ar não, para a pessoa continuar quando ela voltar.
function renewalFailed(result: { status: number; error: unknown }): NextResponse {
  if (result.status >= 500) {
    return NextResponse.json(result.error ?? {}, { status: result.status });
  }
  return unauthenticated(result.error);
}

// Bem acima do que a API aceita: o limite só impede o servidor do Next de guardar um corpo enorme
// na memória antes de a API recusar.
const MAX_BODY_BYTES = 3 * 1024 * 1024;

// "." e ".." seriam resolvidos pelo fetch e levariam a chamada para fora de /api/v1.
function isSafePath(path: string[]): boolean {
  return path.every((segment) => segment !== '.' && segment !== '..');
}

async function readBody(request: NextRequest): Promise<ArrayBuffer | undefined> {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY_BYTES) return undefined;
  const reader = request.body?.getReader();
  if (!reader) return new ArrayBuffer(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body.buffer;
}

// Proxy para a API: põe o access token do cookie no Authorization e renova a sessão uma vez quando
// o token venceu (ADR-0023).
async function handle(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  if (!READ_METHODS.has(request.method) && !isSameOrigin(request)) return crossOriginRefused();

  const { path } = await context.params;
  if (!isSafePath(path)) {
    return NextResponse.json({ code: 'NOT_FOUND', message: 'Route not found' }, { status: 404 });
  }
  const target = `${apiBaseUrl()}/${path.map(encodeURIComponent).join('/')}${request.nextUrl.search}`;
  const headers: Record<string, string> = forwardedHeaders(request.headers);
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }
  const body = READ_METHODS.has(request.method) ? undefined : await readBody(request);
  if (!READ_METHODS.has(request.method) && body === undefined) {
    return NextResponse.json(
      { code: 'PAYLOAD_TOO_LARGE', message: 'Request body too large' },
      { status: 413 },
    );
  }
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;

  const call = (accessToken: string | undefined) =>
    fetch(target, {
      method: request.method,
      headers: accessToken ? { ...headers, authorization: `Bearer ${accessToken}` } : headers,
      body,
      cache: 'no-store',
    }).catch(apiUnavailableResponse);

  let renewed: ApiResult<SessionTokens> | undefined;
  let accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  if (!accessToken && refreshToken) {
    renewed = await refreshSession(refreshToken, forwardedHeaders(request.headers));
    if (!renewed.ok) return renewalFailed(renewed);
    accessToken = renewed.data.accessToken;
  }
  if (!accessToken) return unauthenticated();

  let upstream = await call(accessToken);
  if (upstream.status === 401 && refreshToken && !renewed) {
    renewed = await refreshSession(refreshToken, forwardedHeaders(request.headers));
    if (!renewed.ok) return renewalFailed(renewed);
    upstream = await call(renewed.data.accessToken);
  }

  const responseHeaders = new Headers();
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  const payload = upstream.status === 204 ? null : await upstream.arrayBuffer();
  const response = new NextResponse(payload, { status: upstream.status, headers: responseHeaders });
  if (renewed?.ok) writeSession(response, renewed.data);
  if (upstream.status === 401) clearSession(response);
  return response;
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
