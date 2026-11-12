import { expect, test } from '@playwright/test';
import {
  createPrisma,
  E2E_CONDOMINIUM_NAME,
  E2E_SINDICO_EMAIL,
  loadAuthFixtures,
} from '../../../api/test/e2e/support/fixtures';
import { linkToken, waitForMail } from '../../../api/test/e2e/support/mail';
import { apiSession, apiUrl, signIn } from './support/flows';
import { uniqueCpf } from '../../../api/test/e2e/support/cpf';

// Conta própria do arquivo, criada por convite: a recuperação troca a senha dela.
const EMAIL = `esqueci-web-${Date.now() % 1_000_000}@condominio.io`;
const FIRST = 'senha-senha-antes';
const SECOND = 'senha-senha-depois';

// O segundo passo entra com a senha criada no primeiro.
test.describe.configure({ mode: 'serial' });

test.describe('Recuperação de acesso no navegador', () => {
  test.beforeAll(async ({ request }) => {
    const prisma = createPrisma();
    let condominiumId: string;
    try {
      condominiumId = (await loadAuthFixtures(prisma)).condominiumId;
    } finally {
      await prisma.$disconnect();
    }
    const token = await apiSession(request, E2E_SINDICO_EMAIL);
    const invitation = await request.post(apiUrl('invitations'), {
      headers: { authorization: `Bearer ${token}`, 'x-condominium-id': condominiumId },
      data: { fullName: 'Esqueci Web E2E', email: EMAIL, cpf: uniqueCpf() },
    });
    const invitationToken = ((await invitation.json()) as { token: string }).token;
    const accepted = await request.post(apiUrl(`invitations/${invitationToken}/accept`), {
      data: { password: FIRST },
    });
    expect(accepted.ok()).toBe(true);
  });

  test('pede o link no login, cria a senha nova pelo email e entra', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('link', { name: 'Esqueci minha senha' }).click();
    await page.getByLabel('Email').fill(EMAIL);
    await page.getByRole('button', { name: 'Enviar link' }).click();
    await expect(page.getByText(`Se ${EMAIL} tiver acesso ao Condomín.io`)).toBeVisible();

    // O primeiro email da conta é o do convite; o segundo é o da recuperação.
    const body = await waitForMail(EMAIL, 2);
    await page.goto(`/redefinir-senha/${linkToken(body, 'redefinir-senha')}`);
    await page.getByLabel('Senha nova', { exact: true }).fill(SECOND);
    await page.getByLabel('Repita a senha nova').fill(SECOND);
    await page.getByRole('button', { name: 'Criar senha e entrar' }).click();

    await page.waitForURL(/\/painel$/);
    await expect(page.getByRole('main').getByText(E2E_CONDOMINIUM_NAME)).toBeVisible();
  });

  test('a senha antiga não entra mais, e a nova entra', async ({ page }) => {
    await signIn(page, EMAIL, FIRST);
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'Email ou senha incorretos.',
    );

    await signIn(page, EMAIL, SECOND);
    await page.waitForURL(/\/painel$/);
  });
});
