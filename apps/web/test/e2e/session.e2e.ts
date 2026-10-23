import { expect, test } from '@playwright/test';
import {
  createPrisma,
  E2E_CONDOMINIUM_NAME,
  E2E_EMAIL,
  E2E_SINDICO_EMAIL,
  loadAuthFixtures,
} from '../../../api/test/e2e/support/fixtures';
import { apiSession, apiUrl, signIn } from './support/flows';
import { uniqueCpf } from '../../../api/test/e2e/support/cpf';

test.describe('Sessão no navegador', () => {
  test('E2E-01: morador entra e chega ao painel do condomínio', async ({ page }) => {
    await page.goto('/painel');
    await expect(page).toHaveURL(/\/login/);

    await signIn(page, E2E_EMAIL);

    await expect(page).toHaveURL(/\/painel$/);
    await expect(page.getByRole('heading', { name: 'Olá, Morador' })).toBeVisible();
    await expect(page.getByText(E2E_CONDOMINIUM_NAME).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Próximas reservas' })).toBeVisible();
    // Morador não aprova reserva, então o painel não mostra a fila de aprovação.
    await expect(page.getByRole('heading', { name: 'Aguardando aprovação' })).toHaveCount(0);
  });

  test('os tokens ficam em cookies que o JavaScript da página não lê', async ({
    page,
    context,
  }) => {
    await signIn(page, E2E_EMAIL);
    await expect(page).toHaveURL(/\/painel$/);

    const cookies = await context.cookies();
    const session = cookies.filter((cookie) => cookie.name.startsWith('cio_'));
    expect(session.map((cookie) => cookie.name).sort()).toEqual([
      'cio_at',
      'cio_rt',
      'cio_session',
    ]);
    expect(session.every((cookie) => cookie.httpOnly)).toBe(true);
    expect(await page.evaluate(() => document.cookie)).not.toContain('cio_');
  });

  test('senha errada mostra o erro em português e continua no login', async ({ page }) => {
    await signIn(page, E2E_EMAIL, 'senha-errada-demais');

    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'Email ou senha incorretos.',
    );
    await expect(page).toHaveURL(/\/login/);
  });

  test('sair encerra a sessão, e o painel volta a pedir login', async ({ page }) => {
    await signIn(page, E2E_EMAIL);
    await expect(page).toHaveURL(/\/painel$/);

    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/painel');
    await expect(page).toHaveURL(/\/login/);
  });

  test('síndico vê a fila de aprovação no painel', async ({ page }) => {
    await signIn(page, E2E_SINDICO_EMAIL);

    await expect(page.getByRole('heading', { name: 'Aguardando aprovação' })).toBeVisible();
  });

  test('primeiro acesso: o convidado cria a senha e cai no painel', async ({ page, request }) => {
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
      data: {
        fullName: 'Convidada Web',
        email: `convidada-web-${Date.now()}@condominio.io`,
        cpf: uniqueCpf(),
      },
    });
    expect(invitation.status()).toBe(201);
    const { token: invitationToken } = (await invitation.json()) as { token: string };

    await page.goto(`/convite/${invitationToken}`);
    await page.getByLabel('Crie sua senha').fill('senha-do-convite-1');
    await page.getByLabel('Repita a senha').fill('senha-do-convite-1');
    await page.getByRole('button', { name: 'Ativar acesso' }).click();

    await expect(page).toHaveURL(/\/painel$/);
    await expect(page.getByRole('heading', { name: 'Olá, Convidada' })).toBeVisible();
  });

  test('convite inválido mostra o erro sem revelar mais nada', async ({ page }) => {
    await page.goto('/convite/token-que-nao-existe');
    await page.getByLabel('Crie sua senha').fill('senha-qualquer-1');
    await page.getByLabel('Repita a senha').fill('senha-qualquer-1');
    await page.getByRole('button', { name: 'Ativar acesso' }).click();

    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'Este convite não é válido ou já foi usado.',
    );
  });
});
