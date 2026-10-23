import { expect, test } from '@playwright/test';
import {
  createPrisma,
  E2E_BLOCK_NAME,
  E2E_EMAIL,
  E2E_SINDICO_EMAIL,
  loadAuthFixtures,
} from '../../../api/test/e2e/support/fixtures';
import { apiSession, apiUrl, confirmDialog, signedIn } from './support/flows';

const run = `${Date.now() % 1_000_000}`;
const TITLE = `Aviso Web ${run}`;
const UNIT_IDENTIFIER = `WV${run}`;
// PNG de 1 pixel: decodifica no navegador, então passa pelo preparo da imagem como uma foto real.
const PIXEL_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

// Os passos dependem um do outro: o comunicado publicado é o que gera a notificação lida depois.
test.describe.configure({ mode: 'serial' });

test.describe('Comunicados, notificações e veículos no navegador', () => {
  test.beforeAll(async ({ request }) => {
    const prisma = createPrisma();
    let condominiumId: string;
    let blockId: string;
    let moradorPersonId: string;
    try {
      const fixtures = await loadAuthFixtures(prisma);
      condominiumId = fixtures.condominiumId;
      blockId = fixtures.blockId;
      moradorPersonId = fixtures.personId;
    } finally {
      await prisma.$disconnect();
    }
    const token = await apiSession(request, E2E_SINDICO_EMAIL);
    const unit = await request.post(apiUrl(`condominiums/${condominiumId}/units`), {
      headers: { authorization: `Bearer ${token}` },
      data: { identifier: UNIT_IDENTIFIER, blockId },
    });
    const unitId = ((await unit.json()) as { id: string }).id;
    await request.post(apiUrl(`residents/${moradorPersonId}/link-unit`), {
      headers: { authorization: `Bearer ${token}`, 'x-condominium-id': condominiumId },
      data: { unitId, relationType: 'OWNER' },
    });
  });

  test('morador zera as notificações antes do comunicado novo', async ({ page }) => {
    await signedIn(page, E2E_EMAIL);
    await page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Notificações' })
      .click();
    await page.getByRole('button', { name: 'Marcar todas como lidas' }).click();

    await expect(page.getByText('Nenhuma notificação nova.')).toBeVisible();
  });

  test('síndico escreve o rascunho e publica para o condomínio inteiro', async ({ page }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Comunicados' })
      .click();
    await page.getByRole('link', { name: 'Novo comunicado' }).click();

    await page.getByLabel('Título').fill(TITLE);
    await page.getByLabel('Texto').fill('A água será desligada amanhã das 9h às 12h.');
    await page.getByRole('button', { name: 'Salvar rascunho' }).click();

    await expect(page.getByRole('heading', { name: TITLE })).toBeVisible();
    await expect(page.getByText('Rascunho')).toBeVisible();
    await page.getByLabel('Escolher imagens').setInputFiles({
      name: 'aviso.png',
      mimeType: 'image/png',
      buffer: Buffer.from(PIXEL_PNG, 'base64'),
    });
    await expect(page.getByRole('img', { name: 'Imagem 1 do comunicado' })).toBeVisible();
    await page.getByRole('button', { name: 'Publicar' }).click();
    await page.getByRole('button', { name: 'Publicar agora' }).click();
    await expect(page.getByText(/Publicado em/)).toBeVisible();
  });

  test('morador recebe a notificação, e abrir o comunicado pela lista a deixa lida', async ({
    page,
  }) => {
    await signedIn(page, E2E_EMAIL);
    const nav = page.getByRole('navigation', { name: 'Principal' });
    await nav.getByRole('link', { name: 'Notificações' }).click();
    await expect(page).toHaveURL(/\/notificacoes$/);

    // A distribuição passa pela fila da API, então a notificação chega alguns instantes depois.
    const fresh = page.getByRole('button', { name: /Novo comunicado/ });
    await expect
      .poll(
        async () => {
          await page.reload();
          // Conta só depois de a lista carregar; logo após o reload ela ainda está vazia.
          await page
            .getByRole('main')
            .getByText(/Nenhuma notificação nova\.|Novo comunicado/)
            .first()
            .waitFor();
          return fresh.count();
        },
        { timeout: 20_000, intervals: [1_000] },
      )
      .toBeGreaterThan(0);
    await expect(nav.getByRole('link', { name: /^Notificações\s+1 não lida/ })).toBeVisible();

    await nav.getByRole('link', { name: 'Comunicados' }).click();
    await page.getByRole('link', { name: new RegExp(TITLE) }).click();
    await expect(page.getByRole('heading', { name: TITLE })).toBeVisible();
    await expect(page.getByText('A água será desligada amanhã das 9h às 12h.')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Imagem 1 do comunicado' })).toBeVisible();
    await expect(page.getByLabel('Escolher imagens')).toHaveCount(0);

    await expect(nav.getByRole('link', { name: 'Notificações', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sem notificações novas' })).toBeVisible();
  });

  test('a notificação lida continua levando ao comunicado', async ({ page }) => {
    await signedIn(page, E2E_EMAIL);
    await page.goto('/notificacoes');
    await expect(page.getByText('Nenhuma notificação nova.')).toBeVisible();
    await page.getByRole('tab', { name: 'Todas' }).click();
    await page
      .getByRole('button', { name: /Novo comunicado/ })
      .first()
      .click();

    await expect(page.getByRole('heading', { name: TITLE })).toBeVisible();
  });

  test('morador cadastra e remove um veículo da própria unidade', async ({ page }) => {
    await signedIn(page, E2E_EMAIL);
    await page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Veículos' })
      .click();

    await page
      .getByLabel('Unidade')
      .selectOption({ label: `${E2E_BLOCK_NAME} · ${UNIT_IDENTIFIER}` });
    await page.getByLabel('Placa').fill('abc-1d23');
    await page.getByLabel('Modelo').fill('Onix');
    await page.getByRole('button', { name: 'Cadastrar' }).click();

    await expect(page.getByText('ABC1D23')).toBeVisible();
    await page.getByRole('button', { name: 'Remover ABC1D23' }).click();
    await confirmDialog(page, 'Remover');
    await expect(page.getByText('Nenhum veículo nesta unidade.')).toBeVisible();
  });
});
