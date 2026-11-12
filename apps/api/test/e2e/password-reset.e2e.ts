import { expect, test, type APIRequestContext } from '@playwright/test';
import { createPrisma, E2E_SINDICO_EMAIL, loadAuthFixtures } from './support/fixtures';
import { linkToken, mailsTo, waitForMail } from './support/mail';
import { authHeaders, login, type Session } from './support/session';
import { uniqueCpf } from './support/cpf';

interface ErrorBody {
  code: string;
}

// Conta própria do arquivo, criada por convite: redefinir a senha de uma conta compartilhada
// derrubaria os outros testes.
const EMAIL = `recupera-acesso-${Date.now()}@condominio.io`;
const FIRST = 'senha-senha-antes';
const SECOND = 'senha-senha-depois';
const THIRD = 'senha-senha-terceira';

function signIn(request: APIRequestContext, password: string) {
  return request.post('/api/v1/auth/login', { data: { email: EMAIL, password } });
}

function requestReset(request: APIRequestContext, email: string) {
  return request.post('/api/v1/auth/password-reset', { data: { email } });
}

function confirmReset(request: APIRequestContext, token: string, password: string) {
  return request.post('/api/v1/auth/password-reset/confirm', { data: { token, password } });
}

// Os passos dependem um do outro: cada um parte da senha e dos emails deixados pelo anterior.
test.describe.configure({ mode: 'serial' });

test.describe('Recuperação de acesso por email', () => {
  let firstSession: Session;
  let mailsSoFar = 0;

  test('o convite chega por email e a pessoa entra pelo link dele', async ({ request }) => {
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
      data: { fullName: 'Recupera Acesso E2E', email: EMAIL, cpf: uniqueCpf() },
    });
    expect(invitation.status()).toBe(201);
    expect(await invitation.json()).toMatchObject({ emailSent: true });

    const body = await waitForMail(EMAIL, 1);
    mailsSoFar = 1;
    expect(body).toContain('Olá, Recupera.');
    const accepted = await request.post(
      `/api/v1/invitations/${linkToken(body, 'convite')}/accept`,
      {
        data: { password: FIRST },
      },
    );
    expect(accepted.status()).toBe(200);
    firstSession = (await accepted.json()) as Session;
  });

  test('a tela consulta se a recuperação está disponível, e com email ela está', async ({
    request,
  }) => {
    const response = await request.get('/api/v1/auth/password-reset');

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ available: true });
  });

  test('a resposta é a mesma para email sem conta, e nada é enviado', async ({ request }) => {
    const unknown = `ninguem-${Date.now()}@condominio.io`;

    const response = await requestReset(request, unknown);

    expect(response.status()).toBe(202);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(await mailsTo(unknown)).toHaveLength(0);
  });

  test('o link do email cria a senha nova, derruba as outras sessões e entra', async ({
    request,
  }) => {
    expect((await requestReset(request, EMAIL)).status()).toBe(202);
    mailsSoFar += 1;
    const token = linkToken(await waitForMail(EMAIL, mailsSoFar), 'redefinir-senha');

    const confirmed = await confirmReset(request, token, SECOND);

    expect(confirmed.status()).toBe(200);
    const session = (await confirmed.json()) as Session;
    expect((await request.get('/api/v1/me', { headers: authHeaders(session) })).status()).toBe(200);
    const oldRefresh = await request.post('/api/v1/auth/refresh', {
      data: { refreshToken: firstSession.refreshToken },
    });
    expect(oldRefresh.status()).toBe(401);
    expect((await signIn(request, FIRST)).status()).toBe(401);
    expect((await signIn(request, SECOND)).status()).toBe(200);

    const reused = await confirmReset(request, token, THIRD);
    expect(reused.status()).toBe(400);
    expect(((await reused.json()) as ErrorBody).code).toBe('PASSWORD_RESET_INVALID');
  });

  test('só o link do pedido mais novo vale, e senha curta não gasta o link', async ({
    request,
  }) => {
    await requestReset(request, EMAIL);
    mailsSoFar += 1;
    const older = linkToken(await waitForMail(EMAIL, mailsSoFar), 'redefinir-senha');
    await requestReset(request, EMAIL);
    mailsSoFar += 1;
    const newer = linkToken(await waitForMail(EMAIL, mailsSoFar), 'redefinir-senha');

    const refused = await confirmReset(request, older, THIRD);
    expect(refused.status()).toBe(400);
    expect(((await refused.json()) as ErrorBody).code).toBe('PASSWORD_RESET_INVALID');
    const short = await confirmReset(request, newer, 'curta');
    expect(short.status()).toBe(400);
    expect(((await short.json()) as ErrorBody).code).toBe('VALIDATION_ERROR');
    expect((await confirmReset(request, newer, THIRD)).status()).toBe(200);
    expect((await signIn(request, THIRD)).status()).toBe(200);
  });
});
