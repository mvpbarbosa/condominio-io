import { apiBaseUrl } from './config';

export interface SessionTokens {
  accessToken: string;
  accessTokenExpiresInSeconds: number;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

export type ApiResult<T> =
  { ok: true; status: number; data: T } | { ok: false; status: number; error: unknown };

// Repassa o IP do cliente que o proxy da frente informou: a API limita por IP, e sem isso todos os
// usuários contariam como o servidor do Next (a API só confia no header vindo do BFF, TRUST_PROXY).
export function forwardedHeaders(incoming: Headers): Record<string, string> {
  const headers: Record<string, string> = {};
  const forwardedFor = incoming.get('x-forwarded-for');
  if (forwardedFor) headers['x-forwarded-for'] = forwardedFor;
  const requestId = incoming.get('x-request-id');
  if (requestId) headers['x-request-id'] = requestId;
  return headers;
}

// Resposta de quando a API não atende: o navegador recebe um code próprio em vez de um 500 sem
// corpo, e a tela explica que é o servidor que não respondeu.
export const API_UNAVAILABLE = { code: 'API_UNAVAILABLE', message: 'API unavailable' };

export function apiUnavailableResponse(): Response {
  return new Response(JSON.stringify(API_UNAVAILABLE), {
    status: 503,
    headers: { 'content-type': 'application/json' },
  });
}

export async function postJson<T>(
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl()}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    return { ok: false, status: 503, error: API_UNAVAILABLE };
  }
  const payload: unknown =
    response.status === 204 ? undefined : await response.json().catch(() => undefined);
  return response.ok
    ? { ok: true, status: response.status, data: payload as T }
    : { ok: false, status: response.status, error: payload };
}

// Várias requisições do mesmo navegador podem encontrar o access token vencido ao mesmo tempo. Todas
// renovariam com o mesmo refresh token, e a API trata o segundo uso como reuso e derruba a sessão
// (ADR-0008). A renovação é compartilhada por token, e o resultado fica guardado por alguns segundos
// para a requisição que chegou com o cookie antigo logo depois.
const REUSE_WINDOW_MS = 30_000;
const inflight = new Map<string, Promise<ApiResult<SessionTokens>>>();
const recent = new Map<string, { result: ApiResult<SessionTokens>; until: number }>();

export function refreshSession(
  refreshToken: string,
  headers: Record<string, string> = {},
): Promise<ApiResult<SessionTokens>> {
  const now = Date.now();
  for (const [token, entry] of recent) {
    if (entry.until <= now) recent.delete(token);
  }
  const cached = recent.get(refreshToken);
  if (cached) return Promise.resolve(cached.result);
  const running = inflight.get(refreshToken);
  if (running) return running;

  const promise = postJson<SessionTokens>('/auth/refresh', { refreshToken }, headers)
    .then((result) => {
      if (result.ok) recent.set(refreshToken, { result, until: Date.now() + REUSE_WINDOW_MS });
      return result;
    })
    .finally(() => inflight.delete(refreshToken));
  inflight.set(refreshToken, promise);
  return promise;
}
