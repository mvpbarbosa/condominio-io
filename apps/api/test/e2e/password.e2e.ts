import { expect, test, type APIRequestContext } from '@playwright/test';
import { createPrisma, E2E_SINDICO_EMAIL, loadAuthFixtures } from './support/fixtures';
import { authHeaders, login, type Session } from './support/session';
import { uniqueCpf } from './support/cpf';

interface ErrorBody {
  code: string;
}

// Conta própria do arquivo: trocar a senha de uma conta compartilhada derrubaria os outros testes.
const EMAIL = `troca-senha-${Date.now()}@condominio.io`;
const FIRST = 'senha-senha-antes';
const SECOND = 'senha-senha-depois';

async function signIn(request: APIRequestContext, password: string) {
  return request.post('/api/v1/auth/login', { data: { email: EMAIL, password } });
}

async function changePassword(
  request: APIRequestContext,
  session: Session | undefined,
  data: { currentPassword: string; newPassword: string },
) {
  return request.post('/api/v1/me/password', {
    headers: session ? authHeaders(session) : {},
    data,
  });
}

// Os passos dependem um do outro: a senha trocada no primeiro é a que os seguintes usam.
test.describe.configure({ mode: 'serial' });

test.describe('Troca de senha', () => {
  let session: Session;

  test.beforeAll(async ({ request }) => {
    const prisma = createPrisma();
    let condominiumId: string;
    try {
      condominiumId = (await loadAuthFixtures(prisma)).condominiumId;
    } finally {
      await prisma.$disconnect();
    }
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const invitation = await request.post('/api/v1/invitations', {
      headers: authHeaders(sindico, condominiumId),
      data: { fullName: 'Troca de Senha E2E', email: EMAIL, cpf: uniqueCpf() },
    });
    const { token } = (await invitation.json()) as { token: string };
    const accepted = await request.post(`/api/v1/invitations/${token}/accept`, {
      data: { password: FIRST },
    });
    expect(accepted.status()).toBe(200);
    session = (await accepted.json()) as Session;
  });

  test('troca com a senha atual certa e derruba todas as sessões abertas', async ({ request }) => {
    const other = (await (await signIn(request, FIRST)).json()) as Session;

    const changed = await changePassword(request, session, {
      currentPassword: FIRST,
      newPassword: SECOND,
    });
    expect(changed.status()).toBe(204);

    const refreshed = await request.post('/api/v1/auth/refresh', {
      data: { refreshToken: other.refreshToken },
    });
    expect(refreshed.status()).toBe(401);
    expect((await signIn(request, FIRST)).status()).toBe(401);
    expect((await signIn(request, SECOND)).status()).toBe(200);
  });

  test('senha atual errada responde 403 sem trocar nada', async ({ request }) => {
    const current = (await (await signIn(request, SECOND)).json()) as Session;

    const refused = await changePassword(request, current, {
      currentPassword: 'senha-errada-errada',
      newPassword: 'senha-senha-outra',
    });

    expect(refused.status()).toBe(403);
    expect(((await refused.json()) as ErrorBody).code).toBe('CURRENT_PASSWORD_INVALID');
    expect((await signIn(request, SECOND)).status()).toBe(200);
  });

  test('senha nova curta é recusada, e sem sessão a rota nem abre', async ({ request }) => {
    const current = (await (await signIn(request, SECOND)).json()) as Session;

    const short = await changePassword(request, current, {
      currentPassword: SECOND,
      newPassword: 'curta',
    });
    const anonymous = await changePassword(request, undefined, {
      currentPassword: SECOND,
      newPassword: 'senha-senha-outra',
    });

    expect(short.status()).toBe(400);
    expect(((await short.json()) as ErrorBody).code).toBe('VALIDATION_ERROR');
    expect(anonymous.status()).toBe(401);
  });
});
