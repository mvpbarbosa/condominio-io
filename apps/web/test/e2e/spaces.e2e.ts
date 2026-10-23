import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import {
  createPrisma,
  E2E_EMAIL,
  E2E_SINDICO_EMAIL,
  loadAuthFixtures,
} from '../../../api/test/e2e/support/fixtures';
import { apiSession, apiUrl, signedIn } from './support/flows';

const run = `${Date.now() % 1_000_000}`;
const SPACE = `Salão Detalhe ${run}`;
const UNIT = `WD${run}`;

// Sábados a partir de uma semana: dentro da antecedência do espaço em qualquer fuso do Brasil.
function saturday(weeksAhead: number): string {
  const date = new Date(Date.now() + 7 * 86_400_000);
  while (date.getUTCDay() !== 6) date.setUTCDate(date.getUTCDate() + 1);
  date.setUTCDate(date.getUTCDate() + 7 * weeksAhead);
  return date.toISOString().slice(0, 10);
}

const CLOSED_DAY = saturday(0);
const BLOCKED_DAY = saturday(1);

function shown(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

async function prepare(request: APIRequestContext): Promise<void> {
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
  const headers = { authorization: `Bearer ${token}`, 'x-condominium-id': condominiumId };

  const unit = await request.post(apiUrl(`condominiums/${condominiumId}/units`), {
    headers: { authorization: headers.authorization },
    data: { identifier: UNIT, blockId },
  });
  const unitId = ((await unit.json()) as { id: string }).id;
  await request.post(apiUrl(`residents/${moradorPersonId}/link-unit`), {
    headers,
    data: { unitId, relationType: 'OWNER' },
  });
  const space = await request.post(apiUrl('spaces'), {
    headers,
    data: {
      name: SPACE,
      type: 'party_hall',
      capacity: 20,
      guestLimit: 5,
      approvalRequired: false,
      reservationDuration: 240,
      minimumAdvance: 60,
      maximumAdvance: 60 * 24 * 60,
      cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 60 },
      schedule: [{ weekday: 6, startTime: '10:00', endTime: '22:00' }],
    },
  });
  expect(space.status()).toBe(201);
}

async function openSpace(page: Page): Promise<void> {
  await signedIn(page, E2E_SINDICO_EMAIL);
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Espaços' })
    .click();
  await page.getByRole('link', { name: SPACE }).click();
  await expect(page.getByRole('heading', { name: SPACE })).toBeVisible();
}

// Os passos se somam: a exceção e o bloqueio feitos pelo síndico são o que o morador vê depois.
test.describe.configure({ mode: 'serial' });

test.describe('Página do espaço no navegador', () => {
  test.beforeAll(async ({ request }) => {
    await prepare(request);
  });

  test('síndico muda as regras do espaço pela página dele', async ({ page }) => {
    await openSpace(page);

    await page.getByLabel('Capacidade (pessoas)').fill('30');
    await page.getByRole('checkbox', { name: /precisa de aprovação/ }).check();
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Alterações salvas.')).toBeVisible();

    await page.getByRole('link', { name: 'Voltar para espaços' }).click();
    const row = page.getByRole('listitem').filter({ hasText: SPACE });
    await expect(row).toContainText('até 30 pessoas');
    await expect(row).toContainText('com aprovação');
  });

  test('síndico fecha um sábado e bloqueia a manhã de outro', async ({ page }) => {
    await openSpace(page);

    await page.getByLabel('Data da exceção').fill(CLOSED_DAY);
    await page.getByRole('button', { name: 'Salvar exceção' }).click();
    await expect(page.getByRole('list', { name: 'Exceções' })).toContainText(
      `${shown(CLOSED_DAY)} · Fechado`,
    );

    await page.getByLabel('Início do bloqueio').fill(`${BLOCKED_DAY}T10:00`);
    await page.getByLabel('Fim do bloqueio').fill(`${BLOCKED_DAY}T14:00`);
    await page.getByLabel('Motivo').fill('Manutenção do piso');
    await page.getByRole('button', { name: 'Bloquear' }).click();
    await expect(page.getByRole('list', { name: 'Bloqueios' })).toContainText('Manutenção do piso');
  });

  test('morador não encontra horário no sábado fechado nem na manhã bloqueada', async ({
    page,
  }) => {
    await signedIn(page, E2E_EMAIL);
    await page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Reservas' })
      .click();
    await page.getByRole('link', { name: 'Nova reserva' }).click();
    await page.getByLabel('Espaço').selectOption({ label: SPACE });

    await page.getByLabel('Data').fill(CLOSED_DAY);
    await expect(page.getByText('Nenhum horário livre nesta data.')).toBeVisible();

    await page.getByLabel('Data').fill(BLOCKED_DAY);
    await expect(page.getByRole('radio', { name: '14:00 às 18:00' })).toBeVisible();
    await expect(page.getByRole('radio', { name: '10:00 às 14:00' })).toHaveCount(0);
  });
});
