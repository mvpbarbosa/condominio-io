import { expect, test } from '@playwright/test';
import {
  createPrisma,
  E2E_CONDOMINIUM_NAME,
  E2E_SINDICO_EMAIL,
  loadAuthFixtures,
} from '../../../api/test/e2e/support/fixtures';
import { apiSession, apiUrl, signIn } from './support/flows';
import { uniqueCpf } from '../../../api/test/e2e/support/cpf';

// Conta própria do arquivo: trocar a senha de uma conta compartilhada derrubaria os outros testes.
const EMAIL = `conta-web-${Date.now() % 1_000_000}@condominio.io`;
const FIRST = 'senha-senha-antes';
const SECOND = 'senha-senha-depois';

// O segundo passo entra com a senha trocada no primeiro.
test.describe.configure({ mode: 'serial' });

test.describe('Minha conta no navegador', () => {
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
      data: { fullName: 'Conta Web E2E', email: EMAIL, cpf: uniqueCpf() },
    });
    const invitationToken = ((await invitation.json()) as { token: string }).token;
    const accepted = await request.post(apiUrl(`invitations/${invitationToken}/accept`), {
      data: { password: FIRST },
    });
    expect(accepted.ok()).toBe(true);
  });

  test('vê os próprios dados e acessos e troca a senha', async ({ page }) => {
    await signIn(page, EMAIL, FIRST);
    await page.waitForURL(/\/painel$/);
    await page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Minha conta' })
      .click();

    await expect(page.getByRole('heading', { name: 'Minha conta' })).toBeVisible();
    await expect(page.getByText('Conta Web E2E')).toBeVisible();
    await expect(page.getByRole('main').getByText(E2E_CONDOMINIUM_NAME)).toBeVisible();

    await page.getByLabel('Senha atual').fill(FIRST);
    await page.getByLabel('Senha nova', { exact: true }).fill(SECOND);
    await page.getByLabel('Repita a senha nova').fill(SECOND);
    await page.getByRole('button', { name: 'Trocar senha' }).click();
    await expect(
      page.getByText('Senha trocada. As outras sessões foram encerradas.'),
    ).toBeVisible();

    // A sessão continua com a senha nova: navegar não volta para o login.
    await page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Painel' })
      .click();
    await expect(page.getByRole('heading', { name: /^Olá,/ })).toBeVisible();
  });

  test('a senha antiga deixa de entrar, e a nova entra', async ({ page }) => {
    await signIn(page, EMAIL, FIRST);
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'Email ou senha incorretos.',
    );

    await signIn(page, EMAIL, SECOND);
    await page.waitForURL(/\/painel$/);
    await expect(page.getByRole('heading', { name: /^Olá,/ })).toBeVisible();
  });
});
