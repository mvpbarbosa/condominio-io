import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  createPrisma,
  E2E_EMAIL,
  E2E_PERSON_NAME,
  E2E_SINDICO_EMAIL,
  loadAuthFixtures,
} from './support/fixtures';
import { authHeaders, login, type Session } from './support/session';

interface AuditBody {
  action: string;
  resource: string;
  resourceId: string;
  actorUserId?: string;
  actorName?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  requestId: string;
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

// O espaço abre das 10h às 22h de Brasília; cada teste usa um espaço próprio.
const SATURDAY = nextSaturday();
const MORNING = { startAt: `${SATURDAY}T13:00:00.000Z`, endAt: `${SATURDAY}T17:00:00.000Z` };

async function createSpace(
  request: APIRequestContext,
  session: Session,
  condominiumId: string,
): Promise<string> {
  const response = await request.post('/api/v1/spaces', {
    headers: authHeaders(session, condominiumId),
    data: {
      name: `Espaço auditado ${tag()}`,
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
  expect(response.status()).toBe(201);
  return ((await response.json()) as { id: string }).id;
}

async function auditOf(
  request: APIRequestContext,
  session: Session,
  condominiumId: string,
  resourceId: string,
): Promise<AuditBody[]> {
  const response = await request.get('/api/v1/audit-logs', {
    headers: authHeaders(session, condominiumId),
    params: { resourceId, limit: 100 },
  });
  expect(response.status()).toBe(200);
  return ((await response.json()) as { data: AuditBody[] }).data;
}

// Cada execução recria os dados, então os testes deste arquivo rodam em série.
test.describe.configure({ mode: 'serial' });

test.describe('Auditoria', () => {
  let condominiumId: string;
  let blockId: string;
  let moradorUnitId: string;
  let sindicoUserId: string;
  let moradorUserId: string;

  test.beforeAll(async ({ request }) => {
    const prisma = createPrisma();
    let moradorPersonId: string;
    try {
      const fixtures = await loadAuthFixtures(prisma);
      condominiumId = fixtures.condominiumId;
      blockId = fixtures.blockId;
      moradorPersonId = fixtures.personId;
      moradorUserId = fixtures.userId;
      sindicoUserId = (await prisma.user.findUniqueOrThrow({ where: { email: E2E_SINDICO_EMAIL } }))
        .id;
    } finally {
      await prisma.$disconnect();
    }

    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const unit = await request.post(`/api/v1/condominiums/${condominiumId}/units`, {
      headers: authHeaders(sindico),
      data: { identifier: `AU${tag()}`, blockId },
    });
    moradorUnitId = ((await unit.json()) as { id: string }).id;
    await request.post(`/api/v1/residents/${moradorPersonId}/link-unit`, {
      headers: authHeaders(sindico, condominiumId),
      data: { unitId: moradorUnitId, relationType: 'OWNER' },
    });
  });

  test('aprovação de reserva fica na trilha com o ator e o x-request-id da resposta', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const spaceId = await createSpace(request, sindico, condominiumId);
    const morador = await login(request, E2E_EMAIL);
    const created = await request.post('/api/v1/reservations', {
      headers: authHeaders(morador, condominiumId),
      data: { spaceId, unitId: moradorUnitId, ...MORNING },
    });
    expect(created.status()).toBe(201);
    const reservationId = ((await created.json()) as { id: string }).id;

    const approved = await request.post(`/api/v1/reservations/${reservationId}/approve`, {
      headers: authHeaders(sindico, condominiumId),
    });
    expect(approved.status()).toBe(200);
    const requestId = approved.headers()['x-request-id'];
    expect(requestId).toBeTruthy();

    const trail = await auditOf(request, sindico, condominiumId, reservationId);
    expect(trail.map((entry) => entry.action)).toEqual([
      'reservation.approved',
      'reservation.created',
    ]);
    expect(trail[0]).toMatchObject({
      resource: 'reservation',
      actorUserId: sindicoUserId,
      actorName: 'Síndico E2E',
      requestId,
      after: { status: 'CONFIRMED' },
    });
    expect(trail[1]).toMatchObject({ actorUserId: moradorUserId, actorName: E2E_PERSON_NAME });
  });

  test('expiração feita pelo job entra na trilha sem ator e com o id do job', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const spaceId = await createSpace(request, sindico, condominiumId);
    const morador = await login(request, E2E_EMAIL);
    const created = await request.post('/api/v1/reservations', {
      headers: authHeaders(morador, condominiumId),
      data: { spaceId, unitId: moradorUnitId, ...MORNING },
    });
    const reservationId = ((await created.json()) as { id: string }).id;

    // Adianta o prazo para o passado; quem expira é o job agendado no BullMQ, não o teste.
    const prisma = createPrisma();
    try {
      await prisma.reservation.update({
        where: { id: reservationId },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
    } finally {
      await prisma.$disconnect();
    }

    let expired: AuditBody | undefined;
    await expect
      .poll(
        async () => {
          const trail = await auditOf(request, sindico, condominiumId, reservationId);
          expired = trail.find((entry) => entry.action === 'reservation.expired');
          return expired !== undefined;
        },
        { timeout: 15_000, intervals: [500] },
      )
      .toBe(true);
    expect(expired?.actorUserId).toBeUndefined();
    expect(expired?.actorName).toBeUndefined();
    expect(expired?.requestId).toMatch(/^job:expire-pending:/);
  });

  test('mudança de permissão guarda o antes e o depois', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico, condominiumId);
    const role = await request.post('/api/v1/roles', {
      headers,
      data: { name: `auditado-${tag()}`, permissionKeys: ['space.read'] },
    });
    const roleId = ((await role.json()) as { id: string }).id;

    const updated = await request.patch(`/api/v1/roles/${roleId}/permissions`, {
      headers,
      data: { permissionKeys: ['space.read', 'reservation.read'] },
    });
    expect(updated.status()).toBe(200);

    const trail = await auditOf(request, sindico, condominiumId, roleId);
    expect(trail).toHaveLength(1);
    expect(trail[0]).toMatchObject({
      action: 'identity.role.permissions-changed',
      actorUserId: sindicoUserId,
      before: { permissions: ['space.read'] },
      after: { permissions: ['reservation.read', 'space.read'] },
    });
  });

  test('morador não lê a trilha de auditoria', async ({ request }) => {
    const morador = await login(request, E2E_EMAIL);

    const response = await request.get('/api/v1/audit-logs', {
      headers: authHeaders(morador, condominiumId),
    });

    expect(response.status()).toBe(403);
  });
});
