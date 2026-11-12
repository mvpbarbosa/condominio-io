import { expect, test, type APIRequestContext } from '@playwright/test';
import { createPrisma, E2E_EMAIL, E2E_SINDICO_EMAIL, loadAuthFixtures } from './support/fixtures';
import { authHeaders, login, type Session } from './support/session';

interface NotificationBody {
  id: string;
  type: string;
  payload: { resourceId: string; condominiumId: string };
  read: boolean;
}

function tag(): string {
  return `${Date.now() % 1_000_000}`;
}

function nextSaturday(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 3);
  while (date.getUTCDay() !== 6) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

const SATURDAY = nextSaturday();

async function notificationsOf(
  request: APIRequestContext,
  session: Session,
  unreadOnly = false,
): Promise<NotificationBody[]> {
  const response = await request.get('/api/v1/notifications', {
    headers: authHeaders(session),
    params: { limit: 100, unreadOnly },
  });
  expect(response.status()).toBe(200);
  return ((await response.json()) as { data: NotificationBody[] }).data;
}

// A distribuição passa pela fila e pelo worker, então o teste espera a notificação aparecer.
async function waitForNotification(
  request: APIRequestContext,
  session: Session,
  type: string,
  resourceId: string,
): Promise<NotificationBody> {
  let found: NotificationBody | undefined;
  await expect
    .poll(
      async () => {
        found = (await notificationsOf(request, session)).find(
          (item) => item.type === type && item.payload.resourceId === resourceId,
        );
        return found !== undefined;
      },
      { timeout: 15_000, intervals: [500] },
    )
    .toBe(true);
  return found as NotificationBody;
}

// Cada execução recria os dados, então os testes deste arquivo rodam em série.
test.describe.configure({ mode: 'serial' });

test.describe('Notificações', () => {
  let condominiumId: string;
  let blockId: string;
  let moradorUnitId: string;

  test.beforeAll(async ({ request }) => {
    const prisma = createPrisma();
    let moradorPersonId: string;
    try {
      const fixtures = await loadAuthFixtures(prisma);
      condominiumId = fixtures.condominiumId;
      blockId = fixtures.blockId;
      moradorPersonId = fixtures.personId;
    } finally {
      await prisma.$disconnect();
    }

    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const unit = await request.post(`/api/v1/condominiums/${condominiumId}/units`, {
      headers: authHeaders(sindico),
      data: { identifier: `NT${tag()}`, blockId },
    });
    moradorUnitId = ((await unit.json()) as { id: string }).id;
    await request.post(`/api/v1/residents/${moradorPersonId}/link-unit`, {
      headers: authHeaders(sindico, condominiumId),
      data: { unitId: moradorUnitId, relationType: 'OWNER' },
    });
  });

  test('comunicado publicado chega ao morador e sai da lista de não lidas ao ler', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico, condominiumId);
    const created = await request.post('/api/v1/communications', {
      headers,
      data: {
        title: `Aviso ${tag()}`,
        body: 'Água desligada amanhã.',
        audiences: [{ scope: 'UNIT', targetId: moradorUnitId }],
      },
    });
    const communicationId = ((await created.json()) as { id: string }).id;
    await request.post(`/api/v1/communications/${communicationId}/publish`, { headers });

    const morador = await login(request, E2E_EMAIL);
    const notification = await waitForNotification(
      request,
      morador,
      'communication.published',
      communicationId,
    );
    expect(notification.read).toBe(false);
    expect(notification.payload.condominiumId).toBe(condominiumId);

    // Autor não é notificado do próprio comunicado.
    const authorGot = (await notificationsOf(request, sindico)).some(
      (item) => item.payload.resourceId === communicationId,
    );
    expect(authorGot).toBe(false);

    // Abrir o comunicado pela tela lê a notificação dele; abrir de novo não conta outra vez.
    const opened = await request.post('/api/v1/notifications/read-by-resource', {
      headers: authHeaders(morador),
      data: { resourceId: communicationId },
    });
    expect(opened.status()).toBe(200);
    expect(await opened.json()).toEqual({ updated: 1 });
    const unread = await notificationsOf(request, morador, true);
    expect(unread.map((item) => item.id)).not.toContain(notification.id);
    const again = await request.post('/api/v1/notifications/read-by-resource', {
      headers: authHeaders(morador),
      data: { resourceId: communicationId },
    });
    expect(await again.json()).toEqual({ updated: 0 });

    const read = await request.post(`/api/v1/notifications/${notification.id}/read`, {
      headers: authHeaders(morador),
    });
    expect(read.status()).toBe(204);
    const invalid = await request.post('/api/v1/notifications/read-by-resource', {
      headers: authHeaders(morador),
      data: { resourceId: 'comunicado' },
    });
    expect(invalid.status()).toBe(400);
  });

  test('reserva pendente avisa o síndico, e a aprovação avisa o solicitante (RN-057)', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const sindicoHeaders = authHeaders(sindico, condominiumId);
    const space = await request.post('/api/v1/spaces', {
      headers: sindicoHeaders,
      data: {
        name: `Salão notificado ${tag()}`,
        type: 'party_hall',
        capacity: 20,
        guestLimit: 10,
        approvalRequired: true,
        reservationDuration: 240,
        minimumAdvance: 60,
        maximumAdvance: 60 * 24 * 60,
        cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 60 },
        schedule: [{ weekday: 6, startTime: '10:00', endTime: '22:00' }],
      },
    });
    const spaceId = ((await space.json()) as { id: string }).id;

    const morador = await login(request, E2E_EMAIL);
    const reservation = await request.post('/api/v1/reservations', {
      headers: authHeaders(morador, condominiumId),
      data: {
        spaceId,
        unitId: moradorUnitId,
        startAt: `${SATURDAY}T13:00:00.000Z`,
        endAt: `${SATURDAY}T17:00:00.000Z`,
      },
    });
    expect(reservation.status()).toBe(201);
    const reservationId = ((await reservation.json()) as { id: string }).id;

    await waitForNotification(request, sindico, 'reservation.pending', reservationId);

    await request.post(`/api/v1/reservations/${reservationId}/approve`, {
      headers: sindicoHeaders,
    });
    await waitForNotification(request, morador, 'reservation.approved', reservationId);
  });

  test('marcar todas como lidas e não alcançar notificação de outro usuário', async ({
    request,
  }) => {
    const morador = await login(request, E2E_EMAIL);
    const sindico = await login(request, E2E_SINDICO_EMAIL);

    // Outros arquivos rodam em paralelo e notificam o mesmo morador, então vale conferir as que
    // existiam antes, e não a lista vazia.
    const before = (await notificationsOf(request, morador, true)).map((item) => item.id);
    const all = await request.post('/api/v1/notifications/read-all', {
      headers: authHeaders(morador),
    });
    expect(all.status()).toBe(200);
    const stillUnread = (await notificationsOf(request, morador, true)).map((item) => item.id);
    expect(stillUnread.filter((id) => before.includes(id))).toEqual([]);

    const sindicoNotification = (await notificationsOf(request, sindico))[0];
    const foreign = await request.post(`/api/v1/notifications/${sindicoNotification.id}/read`, {
      headers: authHeaders(morador),
    });
    expect(foreign.status()).toBe(404);
  });

  test('notificações exigem autenticação', async ({ request }) => {
    const response = await request.get('/api/v1/notifications');

    expect(response.status()).toBe(401);
  });
});
