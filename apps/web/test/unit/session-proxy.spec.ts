// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/proxy/[...path]/route';
import { POST as login } from '@/app/api/session/route';
import { refreshSession } from '@/lib/session/tokens';

const ORIGIN = 'http://localhost:3001';

const tokens = (access: string, refresh: string) => ({
  accessToken: access,
  accessTokenExpiresInSeconds: 900,
  refreshToken: refresh,
  refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
});

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function request(
  path: string,
  options: { method?: string; cookies?: string; origin?: string } = {},
) {
  const headers = new Headers({ host: 'localhost:3001' });
  if (options.cookies) headers.set('cookie', options.cookies);
  if (options.origin) headers.set('origin', options.origin);
  return new NextRequest(`${ORIGIN}/api/proxy/${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.method && options.method !== 'GET' ? '{}' : undefined,
  });
}

const context = (path: string[]) => ({ params: Promise.resolve({ path }) });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('proxy da sessão', () => {
  it('põe o access token do cookie no Authorization', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(json(200, { id: 'user-1' })));
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET(
      request('me', { cookies: 'cio_at=token-a; cio_rt=refresh-a' }),
      context(['me']),
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3000/api/v1/me',
      expect.objectContaining({
        headers: expect.objectContaining({ authorization: 'Bearer token-a' }) as unknown,
      }),
    );
  });

  it('renova uma vez quando o token venceu e grava os cookies novos', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(401, { code: 'SESSION_INVALID' }))
      .mockResolvedValueOnce(json(200, tokens('token-b', 'refresh-b')))
      .mockResolvedValueOnce(json(200, { id: 'user-1' }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET(
      request('me', { cookies: 'cio_at=vencido; cio_rt=refresh-renova' }),
      context(['me']),
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(response.cookies.get('cio_at')?.value).toBe('token-b');
    expect(response.cookies.get('cio_rt')?.value).toBe('refresh-b');
  });

  it('sem sessão responde 401 e limpa os cookies', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET(request('me'), context(['me']));

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(response.cookies.get('cio_session')?.value).toBe('');
  });

  it('recusa escrita vinda de outra origem', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const response = await POST(
      request('reservations', {
        method: 'POST',
        cookies: 'cio_at=token-a',
        origin: 'https://site-malicioso.io',
      }),
      context(['reservations']),
    );

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('limites do proxy', () => {
  it('recusa "." e ".." no caminho sem chamar a API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET(
      request('../health/ready', { cookies: 'cio_at=token-a' }),
      context(['..', 'health', 'ready']),
    );

    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('recusa corpo acima do limite antes de chegar à API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const headers = new Headers({
      host: 'localhost:3001',
      origin: ORIGIN,
      cookie: 'cio_at=token-a',
      'content-type': 'application/json',
    });

    const response = await POST(
      new NextRequest(`${ORIGIN}/api/proxy/communications`, {
        method: 'POST',
        headers,
        body: 'x'.repeat(3 * 1024 * 1024 + 1),
      }),
      context(['communications']),
    );

    expect(response.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('API fora do ar', () => {
  const unreachable = () => Promise.reject(new TypeError('fetch failed'));

  it('o proxy responde 503 com code próprio e mantém a sessão', async () => {
    vi.stubGlobal('fetch', vi.fn(unreachable));

    const response = await GET(
      request('me', { cookies: 'cio_at=token-a; cio_rt=refresh-a' }),
      context(['me']),
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: 'API_UNAVAILABLE' });
    expect(response.cookies.get('cio_session')).toBeUndefined();
  });

  it('renovação sem resposta da API não derruba a sessão', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(401, { code: 'SESSION_INVALID' }))
      .mockImplementationOnce(unreachable);
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET(
      request('me', { cookies: 'cio_at=vencido; cio_rt=refresh-sem-api' }),
      context(['me']),
    );

    expect(response.status).toBe(503);
    expect(response.cookies.get('cio_session')).toBeUndefined();
  });

  it('o login explica que o servidor não respondeu', async () => {
    vi.stubGlobal('fetch', vi.fn(unreachable));
    const headers = new Headers({
      host: 'localhost:3001',
      origin: ORIGIN,
      'content-type': 'application/json',
    });

    const response = await login(
      new NextRequest(`${ORIGIN}/api/session`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ email: 'a@b.io', password: 'senha-senha-antes' }),
      }),
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: 'API_UNAVAILABLE' });
  });
});

describe('refreshSession', () => {
  it('requisições simultâneas com o mesmo refresh token renovam uma vez só', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(json(200, tokens('token-c', 'refresh-c'))));
    vi.stubGlobal('fetch', fetchMock);

    const results = await Promise.all([
      refreshSession('refresh-simultaneo'),
      refreshSession('refresh-simultaneo'),
      refreshSession('refresh-simultaneo'),
    ]);
    const late = await refreshSession('refresh-simultaneo');

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(results.every((result) => result.ok)).toBe(true);
    expect(late).toEqual(results[0]);
  });

  it('falha de renovação não fica guardada', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(401, { code: 'SESSION_INVALID' }))
      .mockResolvedValueOnce(json(200, tokens('token-d', 'refresh-d')));
    vi.stubGlobal('fetch', fetchMock);

    expect((await refreshSession('refresh-falho')).ok).toBe(false);
    expect((await refreshSession('refresh-falho')).ok).toBe(true);
  });
});
