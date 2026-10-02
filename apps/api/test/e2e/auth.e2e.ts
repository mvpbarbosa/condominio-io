import { expect, test } from '@playwright/test';
import {
  E2E_CONDOMINIUM_NAME,
  E2E_CPF_LAST4,
  E2E_EMAIL,
  E2E_PASSWORD,
  E2E_PERSON_NAME,
} from './support/fixtures';

interface SessionBody {
  accessToken: string;
  accessTokenExpiresInSeconds: number;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

// Um único login serve os casos de sucesso; os casos de erro usam requisições próprias.
test.describe.configure({ mode: 'serial' });

test.describe('Autenticação', () => {
  test('login devolve o par de tokens e /me responde com pessoa e vínculos', async ({
    request,
  }) => {
    const login = await request.post('/api/v1/auth/login', {
      data: { email: E2E_EMAIL, password: E2E_PASSWORD },
    });
    expect(login.status()).toBe(200);
    const session = (await login.json()) as SessionBody;
    expect(session.accessToken).toBeTruthy();
    expect(session.refreshToken).toBeTruthy();
    expect(session.accessTokenExpiresInSeconds).toBeGreaterThan(0);

    const me = await request.get('/api/v1/me', {
      headers: { authorization: `Bearer ${session.accessToken}` },
    });
    expect(me.status()).toBe(200);
    expect(await me.json()).toMatchObject({
      email: E2E_EMAIL,
      status: 'ACTIVE',
      person: { fullName: E2E_PERSON_NAME, cpfLast4: E2E_CPF_LAST4 },
      memberships: [
        {
          status: 'ACTIVE',
          condominiumName: E2E_CONDOMINIUM_NAME,
          roles: [{ name: 'morador' }],
          permissions: expect.arrayContaining(['reservation.create']) as unknown,
        },
      ],
      platformPermissions: [],
    });

    const memberships = await request.get('/api/v1/me/memberships', {
      headers: { authorization: `Bearer ${session.accessToken}` },
    });
    expect(memberships.status()).toBe(200);
    expect(await memberships.json()).toHaveLength(1);
  });

  test('refresh rotaciona a sessão e o token antigo reapresentado é recusado', async ({
    request,
  }) => {
    const login = await request.post('/api/v1/auth/login', {
      data: { email: E2E_EMAIL, password: E2E_PASSWORD },
    });
    const session = (await login.json()) as SessionBody;

    const refreshed = await request.post('/api/v1/auth/refresh', {
      data: { refreshToken: session.refreshToken },
    });
    expect(refreshed.status()).toBe(200);
    const rotated = (await refreshed.json()) as SessionBody;
    expect(rotated.refreshToken).not.toBe(session.refreshToken);

    const reused = await request.post('/api/v1/auth/refresh', {
      data: { refreshToken: session.refreshToken },
    });
    expect(reused.status()).toBe(401);
    expect(await reused.json()).toMatchObject({ code: 'SESSION_REUSE_DETECTED' });

    // A família foi revogada, então o token rotacionado também deixa de valer.
    const afterReuse = await request.post('/api/v1/auth/refresh', {
      data: { refreshToken: rotated.refreshToken },
    });
    expect(afterReuse.status()).toBe(401);
    expect(await afterReuse.json()).toMatchObject({ code: 'SESSION_INVALID' });
  });

  test('logout encerra a sessão', async ({ request }) => {
    const login = await request.post('/api/v1/auth/login', {
      data: { email: E2E_EMAIL, password: E2E_PASSWORD },
    });
    const session = (await login.json()) as SessionBody;

    const logout = await request.post('/api/v1/auth/logout', {
      data: { refreshToken: session.refreshToken },
    });
    expect(logout.status()).toBe(204);

    const refreshed = await request.post('/api/v1/auth/refresh', {
      data: { refreshToken: session.refreshToken },
    });
    expect(refreshed.status()).toBe(401);
    expect(await refreshed.json()).toMatchObject({ code: 'SESSION_INVALID' });
  });

  test('senha errada e email inexistente respondem o mesmo erro', async ({ request }) => {
    const wrongPassword = await request.post('/api/v1/auth/login', {
      data: { email: E2E_EMAIL, password: 'senha-errada' },
    });
    const unknownEmail = await request.post('/api/v1/auth/login', {
      data: { email: 'ninguem-e2e@condominio.io', password: E2E_PASSWORD },
    });

    expect(wrongPassword.status()).toBe(401);
    expect(unknownEmail.status()).toBe(401);
    expect(await wrongPassword.json()).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(await unknownEmail.json()).toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  test('/me exige token válido', async ({ request }) => {
    const withoutToken = await request.get('/api/v1/me');
    const withGarbage = await request.get('/api/v1/me', {
      headers: { authorization: 'Bearer nao-e-um-token' },
    });

    expect(withoutToken.status()).toBe(401);
    expect(withGarbage.status()).toBe(401);
    expect(await withoutToken.json()).toMatchObject({ code: 'UNAUTHORIZED' });
  });

  test('payload inválido responde erro de validação com detalhes', async ({ request }) => {
    const response = await request.post('/api/v1/auth/login', { data: { email: E2E_EMAIL } });

    expect(response.status()).toBe(400);
    expect(await response.json()).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: [{ field: 'password' }],
    });
  });
});
