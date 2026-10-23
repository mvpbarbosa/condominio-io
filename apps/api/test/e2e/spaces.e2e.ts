import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  createPrisma,
  E2E_ADDRESS,
  E2E_EMAIL,
  E2E_OTHER_TENANT_EMAIL,
  E2E_PLATFORM_EMAIL,
  E2E_SINDICO_EMAIL,
  loadAuthFixtures,
} from './support/fixtures';
import { authHeaders, login, type Session } from './support/session';

interface Period {
  startAt: string;
  endAt: string;
}

interface SpaceBody {
  id: string;
  name: string;
  status: string;
  capacity: number;
  approvalRequired: boolean;
  reservationLimit?: number;
  fee?: string;
  schedule: { weekday: number; startTime: string; endTime: string }[];
  exceptions: { date: string; isClosed: boolean }[];
  blocks: { id: string }[];
}

interface AvailabilityBody {
  date: string;
  timeZone: string;
  openWindows: Period[];
  freeWindows: Period[];
  slots: Period[];
}

interface ErrorBody {
  code: string;
}

// Próximo sábado a pelo menos três dias, para ficar dentro da antecedência mínima.
function nextSaturday(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 3);
  while (date.getUTCDay() !== 6) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

const SATURDAY = nextSaturday();

function spacePayload(name: string) {
  return {
    name,
    type: 'party_hall',
    capacity: 40,
    guestLimit: 30,
    approvalRequired: false,
    reservationDuration: 120,
    minimumAdvance: 60,
    maximumAdvance: 60 * 24 * 60,
    cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 1440 },
    schedule: [{ weekday: 6, startTime: '10:00', endTime: '18:00' }],
  };
}

async function createSpace(
  request: APIRequestContext,
  session: Session,
  condominiumId: string,
  name: string,
): Promise<SpaceBody> {
  const response = await request.post('/api/v1/spaces', {
    headers: authHeaders(session, condominiumId),
    data: spacePayload(name),
  });
  expect(response.status()).toBe(201);
  return (await response.json()) as SpaceBody;
}

// Cada execução recria os dados, então os testes deste arquivo rodam em série.
test.describe.configure({ mode: 'serial' });

test.describe('Espaços, horários e disponibilidade', () => {
  let tenantId: string;
  let condominiumId: string;

  test.beforeAll(async () => {
    const prisma = createPrisma();
    try {
      const fixtures = await loadAuthFixtures(prisma);
      tenantId = fixtures.tenantId;
      condominiumId = fixtures.condominiumId;
    } finally {
      await prisma.$disconnect();
    }
  });

  test('síndico cria espaço com grade; morador lê e não cria', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const space = await createSpace(request, sindico, condominiumId, `Salão ${Date.now()}`);
    expect(space.schedule).toEqual([{ weekday: 6, startTime: '10:00', endTime: '18:00' }]);

    const repeated = await request.post('/api/v1/spaces', {
      headers: authHeaders(sindico, condominiumId),
      data: spacePayload(space.name.toUpperCase()),
    });
    expect(repeated.status()).toBe(409);
    expect(((await repeated.json()) as ErrorBody).code).toBe('SPACE_NAME_TAKEN');

    const morador = await login(request, E2E_EMAIL);
    const headers = authHeaders(morador, condominiumId);
    const detail = await request.get(`/api/v1/spaces/${space.id}`, { headers });
    expect(detail.status()).toBe(200);
    expect(((await detail.json()) as SpaceBody).capacity).toBe(40);

    const create = await request.post('/api/v1/spaces', {
      headers,
      data: spacePayload(`Não Deveria ${Date.now()}`),
    });
    expect(create.status()).toBe(403);
  });

  test('faixa que passa da meia-noite não encosta na do dia seguinte', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);

    const response = await request.post('/api/v1/spaces', {
      headers: authHeaders(sindico, condominiumId),
      data: {
        ...spacePayload(`Quadra noturna ${Date.now()}`),
        schedule: [
          { weekday: 6, startTime: '20:00', endTime: '03:00' },
          { weekday: 0, startTime: '02:00', endTime: '10:00' },
        ],
      },
    });

    expect(response.status()).toBe(400);
    expect(((await response.json()) as ErrorBody).code).toBe('VALIDATION_ERROR');
  });

  test('regra incoerente é recusada', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);

    const response = await request.post('/api/v1/spaces', {
      headers: authHeaders(sindico, condominiumId),
      data: { ...spacePayload(`Quadra ${Date.now()}`), guestLimit: 50 },
    });

    expect(response.status()).toBe(400);
    expect(((await response.json()) as ErrorBody).code).toBe('VALIDATION_ERROR');
  });

  test('disponibilidade usa o fuso do condomínio e desconta reserva ativa', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const space = await createSpace(request, sindico, condominiumId, `Churrasqueira ${Date.now()}`);

    const prisma = createPrisma();
    try {
      const unit = await prisma.unit.create({
        data: { condominiumId, identifier: `D${Date.now() % 1_000_000}` },
      });
      const user = await prisma.user.findUniqueOrThrow({ where: { email: E2E_EMAIL } });
      // A reserva de verdade entra com o módulo de reservas; aqui ela só ocupa o horário.
      await prisma.reservation.create({
        data: {
          condominiumId,
          spaceId: space.id,
          unitId: unit.id,
          requestedByUserId: user.id,
          status: 'CONFIRMED',
          startAt: new Date(`${SATURDAY}T15:00:00Z`),
          endAt: new Date(`${SATURDAY}T17:00:00Z`),
        },
      });
    } finally {
      await prisma.$disconnect();
    }

    const morador = await login(request, E2E_EMAIL);
    const response = await request.get(`/api/v1/spaces/${space.id}/availability`, {
      headers: authHeaders(morador, condominiumId),
      params: { date: SATURDAY },
    });
    expect(response.status()).toBe(200);
    const availability = (await response.json()) as AvailabilityBody;

    // 10h às 18h em Brasília = 13h às 21h UTC.
    expect(availability.timeZone).toBe('America/Sao_Paulo');
    expect(availability.openWindows).toEqual([
      { startAt: `${SATURDAY}T13:00:00.000Z`, endAt: `${SATURDAY}T21:00:00.000Z` },
    ]);
    expect(availability.slots.map((slot) => slot.startAt)).toEqual([
      `${SATURDAY}T13:00:00.000Z`,
      `${SATURDAY}T17:00:00.000Z`,
      `${SATURDAY}T19:00:00.000Z`,
    ]);

    const conflict = await request.post(`/api/v1/spaces/${space.id}/block`, {
      headers: authHeaders(sindico, condominiumId),
      data: {
        startAt: `${SATURDAY}T14:00:00.000Z`,
        endAt: `${SATURDAY}T16:00:00.000Z`,
        reason: 'Manutenção',
      },
    });
    expect(conflict.status()).toBe(409);
    expect(((await conflict.json()) as ErrorBody).code).toBe('SPACE_BLOCK_CONFLICT');
  });

  test('bloqueio e exceção mudam a disponibilidade', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico, condominiumId);
    const space = await createSpace(request, sindico, condominiumId, `Quadra ${Date.now()}`);

    const blocked = await request.post(`/api/v1/spaces/${space.id}/block`, {
      headers,
      data: {
        startAt: `${SATURDAY}T13:00:00.000Z`,
        endAt: `${SATURDAY}T17:00:00.000Z`,
        reason: 'Pintura da quadra',
      },
    });
    expect(blocked.status()).toBe(201);

    const afterBlock = await request.get(`/api/v1/spaces/${space.id}/availability`, {
      headers,
      params: { date: SATURDAY },
    });
    expect(((await afterBlock.json()) as AvailabilityBody).openWindows).toEqual([
      { startAt: `${SATURDAY}T17:00:00.000Z`, endAt: `${SATURDAY}T21:00:00.000Z` },
    ]);

    const closed = await request.post(`/api/v1/spaces/${space.id}/schedule-exceptions`, {
      headers,
      data: { date: SATURDAY, isClosed: true },
    });
    expect(closed.status()).toBe(201);

    const afterException = await request.get(`/api/v1/spaces/${space.id}/availability`, {
      headers,
      params: { date: SATURDAY },
    });
    const closedDay = (await afterException.json()) as AvailabilityBody;
    expect(closedDay.openWindows).toEqual([]);
    expect(closedDay.slots).toEqual([]);

    const detail = await request.get(`/api/v1/spaces/${space.id}`, { headers });
    const body = (await detail.json()) as SpaceBody;
    expect(body.exceptions).toEqual([{ date: SATURDAY, isClosed: true }]);
    expect(body.blocks).toHaveLength(1);
  });

  test('espaço desativado não oferece horário', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico, condominiumId);
    const space = await createSpace(request, sindico, condominiumId, `Cinema ${Date.now()}`);

    const updated = await request.patch(`/api/v1/spaces/${space.id}`, {
      headers,
      data: { status: 'INACTIVE', approvalRequired: true },
    });
    expect(updated.status()).toBe(200);
    const body = (await updated.json()) as SpaceBody;
    expect(body.status).toBe('INACTIVE');
    expect(body.approvalRequired).toBe(true);

    const availability = await request.get(`/api/v1/spaces/${space.id}/availability`, {
      headers,
      params: { date: SATURDAY },
    });
    expect(((await availability.json()) as AvailabilityBody).slots).toEqual([]);
  });

  test('limite e taxa ficam quando ausentes e saem com null', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico, condominiumId);
    const space = await createSpace(request, sindico, condominiumId, `Lounge ${Date.now()}`);

    const withRules = await request.patch(`/api/v1/spaces/${space.id}`, {
      headers,
      data: { reservationLimit: 2, fee: '150.00' },
    });
    expect(withRules.status()).toBe(200);

    const kept = await request.patch(`/api/v1/spaces/${space.id}`, {
      headers,
      data: { approvalRequired: true },
    });
    expect((await kept.json()) as SpaceBody).toMatchObject({ reservationLimit: 2, fee: '150.00' });

    const cleared = await request.patch(`/api/v1/spaces/${space.id}`, {
      headers,
      data: { reservationLimit: null, fee: null },
    });
    expect(cleared.status()).toBe(200);
    const detail = (await (
      await request.get(`/api/v1/spaces/${space.id}`, { headers })
    ).json()) as SpaceBody;
    expect(detail.reservationLimit).toBeUndefined();
    expect(detail.fee).toBeUndefined();
    expect(detail.approvalRequired).toBe(true);
  });

  test('data inválida e espaço de outro tenant são recusados', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const space = await createSpace(request, sindico, condominiumId, `Sala ${Date.now()}`);

    const invalidDate = await request.get(`/api/v1/spaces/${space.id}/availability`, {
      headers: authHeaders(sindico, condominiumId),
      params: { date: '10/10/2026' },
    });
    expect(invalidDate.status()).toBe(400);

    const outsider = await login(request, E2E_OTHER_TENANT_EMAIL);
    const foreign = await request.get(`/api/v1/spaces/${space.id}`, {
      headers: authHeaders(outsider, condominiumId),
    });
    expect(foreign.status()).toBe(403);
  });

  test('condomínio informa o fuso e recusa fuso desconhecido na criação', async ({ request }) => {
    const morador = await login(request, E2E_EMAIL);
    const condominium = await request.get(`/api/v1/condominiums/${condominiumId}`, {
      headers: authHeaders(morador),
    });
    expect(((await condominium.json()) as { timezone: string }).timezone).toBe('America/Sao_Paulo');

    const platform = await login(request, E2E_PLATFORM_EMAIL);
    const invalid = await request.post('/api/v1/condominiums', {
      headers: authHeaders(platform),
      data: {
        tenantId,
        name: 'Residencial Fuso',
        legalName: 'Residencial Fuso LTDA',
        document: '11.444.777/0001-61',
        address: E2E_ADDRESS,
        timezone: 'America/Atlantida',
      },
    });
    expect(invalid.status()).toBe(400);
    expect(((await invalid.json()) as ErrorBody).code).toBe('VALIDATION_ERROR');
  });
});
