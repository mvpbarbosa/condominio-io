import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  createPrisma,
  E2E_BLOCK_NAME,
  E2E_EMAIL,
  E2E_SINDICO_EMAIL,
  loadAuthFixtures,
} from '../../../api/test/e2e/support/fixtures';
import { apiSession, apiUrl, confirmDialog, signedIn } from './support/flows';

const run = `${Date.now() % 1_000_000}`;
const SPACE_NAME = `Salão Web ${run}`;
const UNIT_IDENTIFIER = `WR${run}`;

// Amanhã no fuso do condomínio, no formato do campo de data.
function tomorrow(): string {
  const date = new Date(Date.now() + 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(date);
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
    data: { identifier: UNIT_IDENTIFIER, blockId },
  });
  const unitId = ((await unit.json()) as { id: string }).id;
  await request.post(apiUrl(`residents/${moradorPersonId}/link-unit`), {
    headers,
    data: { unitId, relationType: 'OWNER' },
  });
  const space = await request.post(apiUrl('spaces'), {
    headers,
    data: {
      name: SPACE_NAME,
      type: 'party_hall',
      capacity: 20,
      guestLimit: 5,
      approvalRequired: true,
      reservationDuration: 120,
      minimumAdvance: 60,
      maximumAdvance: 60 * 24 * 30,
      cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 60 },
      schedule: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        weekday,
        startTime: '08:00',
        endTime: '22:00',
      })),
    },
  });
  expect(space.status()).toBe(201);
}

// Os três passos dependem um do outro: a reserva criada é a aprovada e depois a cancelada.
test.describe.configure({ mode: 'serial' });

test.describe('Reservas no navegador', () => {
  test.beforeAll(async ({ request }) => {
    await prepare(request);
  });

  test('morador reserva pela tela e a reserva fica aguardando aprovação', async ({ page }) => {
    await signedIn(page, E2E_EMAIL);
    await page.getByRole('link', { name: 'Reservas' }).click();
    await page.getByRole('link', { name: 'Nova reserva' }).click();

    await page.getByLabel('Espaço').selectOption({ label: SPACE_NAME });
    await expect(page.getByText(/aguardando aprovação do síndico/)).toBeVisible();
    await page.getByLabel('Data').fill(tomorrow());
    await page.getByRole('radio', { name: '10:00 às 12:00' }).click();
    await page
      .getByLabel('Unidade')
      .selectOption({ label: `${E2E_BLOCK_NAME} · ${UNIT_IDENTIFIER}` });
    await page.getByRole('button', { name: 'Adicionar convidado' }).click();
    await page.getByLabel('Nome do convidado 1').fill('Ana Souza');
    await page.getByRole('button', { name: 'Reservar' }).click();

    await expect(page).toHaveURL(/\/reservas$/);
    const row = page.getByRole('listitem').filter({ hasText: SPACE_NAME });
    await expect(row).toContainText('Aguardando aprovação');
    await expect(row).toContainText('1 convidado(s)');
  });

  test('síndico aprova na fila de aprovação', async ({ page }) => {
    await signedIn(page, E2E_SINDICO_EMAIL);
    await page.goto('/reservas');
    await page.getByRole('tab', { name: 'Aguardando aprovação' }).click();

    const pending = page.getByRole('listitem').filter({ hasText: SPACE_NAME });
    await pending.getByRole('button', { name: 'Aprovar' }).click();
    await confirmDialog(page, 'Aprovar');
    await expect(pending).toHaveCount(0);

    await page.getByRole('tab', { name: 'Próximas' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: SPACE_NAME })).toContainText(
      'Confirmada',
    );
  });

  test('morador cancela a própria reserva', async ({ page }) => {
    await signedIn(page, E2E_EMAIL);
    await page.goto('/reservas');

    const row = page.getByRole('listitem').filter({ hasText: SPACE_NAME });
    await row.getByRole('button', { name: 'Cancelar' }).click();
    await confirmDialog(page, 'Cancelar reserva');

    await expect(row).toContainText('Cancelada');
    await expect(row.getByRole('button', { name: 'Cancelar' })).toHaveCount(0);
  });
});
