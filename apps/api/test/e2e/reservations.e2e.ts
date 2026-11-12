import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  createPrisma,
  E2E_EMAIL,
  E2E_OTHER_TENANT_EMAIL,
  E2E_SINDICO_EMAIL,
  loadAuthFixtures,
} from './support/fixtures';
import { authHeaders, login, type Session } from './support/session';

interface ReservationBody {
  id: string;
  status: string;
  unitId: string;
  startAt: string;
  endAt: string;
  expiresAt?: string;
  guestCount: number;
  guests: { name: string; phone?: string }[];
  visitorVehicles: { plate: string; model?: string }[];
}

interface ErrorBody {
  code: string;
  details?: { field: string; messages: string[] }[];
}

interface AvailabilityBody {
  slots: { startAt: string; endAt: string }[];
}

// Próximo sábado a pelo menos três dias, dentro da antecedência configurada.
function nextSaturday(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 3);
  while (date.getUTCDay() !== 6) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function nextDay(date: string): string {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

const SATURDAY = nextSaturday();
// 14h às 18h de Brasília: um dos horários da grade de 4h de um dia que abre às 10h.
const AFTERNOON = { startAt: `${SATURDAY}T17:00:00.000Z`, endAt: `${SATURDAY}T21:00:00.000Z` };
// Sábado 23h de Brasília: depois do fechamento das 22h.
const AFTER_CLOSING = {
  startAt: `${nextDay(SATURDAY)}T02:00:00.000Z`,
  endAt: `${nextDay(SATURDAY)}T06:00:00.000Z`,
};

function tag(): string {
  return `${Date.now() % 1_000_000}`;
}

async function createSpace(
  request: APIRequestContext,
  sindico: Session,
  condominiumId: string,
  approvalRequired: boolean,
): Promise<string> {
  const response = await request.post('/api/v1/spaces', {
    headers: authHeaders(sindico, condominiumId),
    data: {
      name: `Espaço ${approvalRequired ? 'com' : 'sem'} aprovação ${tag()}`,
      type: 'party_hall',
      capacity: 40,
      guestLimit: 30,
      approvalRequired,
      reservationDuration: 240,
      minimumAdvance: 60,
      maximumAdvance: 60 * 24 * 60,
      cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 1440 },
      schedule: [{ weekday: 6, startTime: '10:00', endTime: '22:00' }],
    },
  });
  expect(response.status()).toBe(201);
  return ((await response.json()) as { id: string }).id;
}

async function freeSlots(
  request: APIRequestContext,
  headers: Record<string, string>,
  spaceId: string,
): Promise<string[]> {
  const response = await request.get(`/api/v1/spaces/${spaceId}/availability`, {
    headers,
    params: { date: SATURDAY },
  });
  expect(response.status()).toBe(200);
  return ((await response.json()) as AvailabilityBody).slots.map((slot) => slot.startAt);
}

// Cada execução recria os dados, então os testes deste arquivo rodam em série.
test.describe.configure({ mode: 'serial' });

test.describe('Reservas', () => {
  let condominiumId: string;
  let blockId: string;
  let otherCondominiumId: string;
  let moradorUnitId: string;
  let otherUnitId: string;

  test.beforeAll(async ({ request }) => {
    const prisma = createPrisma();
    let moradorPersonId: string;
    try {
      const fixtures = await loadAuthFixtures(prisma);
      condominiumId = fixtures.condominiumId;
      blockId = fixtures.blockId;
      otherCondominiumId = fixtures.otherCondominiumId;
      moradorPersonId = fixtures.personId;
    } finally {
      await prisma.$disconnect();
    }

    // O morador precisa de vínculo com a unidade para reservar (RN-037).
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico, condominiumId);
    const unitFor = async (identifier: string): Promise<string> => {
      const response = await request.post(`/api/v1/condominiums/${condominiumId}/units`, {
        headers: authHeaders(sindico),
        data: { identifier, blockId },
      });
      expect(response.status()).toBe(201);
      return ((await response.json()) as { id: string }).id;
    };
    moradorUnitId = await unitFor(`RS${tag()}A`);
    otherUnitId = await unitFor(`RS${tag()}B`);
    const linked = await request.post(`/api/v1/residents/${moradorPersonId}/link-unit`, {
      headers,
      data: { unitId: moradorUnitId, relationType: 'OWNER' },
    });
    expect(linked.status()).toBe(201);
  });

  test('E2E-02: morador reserva com convidado e veículo e o horário some da agenda', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const spaceId = await createSpace(request, sindico, condominiumId, false);
    const morador = await login(request, E2E_EMAIL);
    const headers = authHeaders(morador, condominiumId);
    const slotsBefore = await freeSlots(request, headers, spaceId);
    expect(slotsBefore).toContain(AFTERNOON.startAt);

    const created = await request.post('/api/v1/reservations', {
      headers,
      data: {
        spaceId,
        unitId: moradorUnitId,
        ...AFTERNOON,
        guests: [{ name: 'Ana Souza', phone: '(11) 91234-5678' }],
        visitorVehicles: [{ plate: 'abc-1d23', model: 'Onix' }],
      },
    });
    expect(created.status()).toBe(201);
    const reservation = (await created.json()) as ReservationBody;
    expect(reservation.status).toBe('CONFIRMED');
    expect(reservation.guestCount).toBe(1);
    expect(reservation.guests).toEqual([{ name: 'Ana Souza', phone: '+5511912345678' }]);
    expect(reservation.visitorVehicles).toEqual([{ plate: 'ABC1D23', model: 'Onix' }]);

    expect(await freeSlots(request, headers, spaceId)).not.toContain(AFTERNOON.startAt);

    const listed = await request.get('/api/v1/reservations', { headers, params: { spaceId } });
    const ids = ((await listed.json()) as { data: ReservationBody[] }).data.map((item) => item.id);
    expect(ids).toEqual([reservation.id]);

    const conflict = await request.post('/api/v1/reservations', {
      headers: authHeaders(sindico, condominiumId),
      data: { spaceId, unitId: otherUnitId, ...AFTERNOON },
    });
    expect(conflict.status()).toBe(409);
    expect(((await conflict.json()) as ErrorBody).code).toBe('RESERVATION_CONFLICT');
  });

  test('dia inteiro de sábado ao meio-dia até as 2h de domingo vira uma reserva só', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const created = await request.post('/api/v1/spaces', {
      headers: authHeaders(sindico, condominiumId),
      data: {
        name: `Salão da noite ${tag()}`,
        type: 'party_hall',
        capacity: 60,
        guestLimit: 50,
        approvalRequired: false,
        reservationMode: 'FULL_PERIOD',
        minimumAdvance: 60,
        maximumAdvance: 60 * 24 * 60,
        cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 1440 },
        schedule: [{ weekday: 6, startTime: '12:00', endTime: '02:00' }],
      },
    });
    expect(created.status()).toBe(201);
    const space = (await created.json()) as {
      id: string;
      reservationMode: string;
      reservationDuration?: number;
      schedule: { weekday: number; startTime: string; endTime: string }[];
    };
    expect(space.reservationMode).toBe('FULL_PERIOD');
    expect(space.reservationDuration).toBeUndefined();
    expect(space.schedule).toEqual([{ weekday: 6, startTime: '12:00', endTime: '02:00' }]);

    const morador = await login(request, E2E_EMAIL);
    const headers = authHeaders(morador, condominiumId);
    // Meio-dia de sábado às 2h de domingo em Brasília = 15h de sábado às 5h de domingo em UTC.
    const night = {
      startAt: `${SATURDAY}T15:00:00.000Z`,
      endAt: `${nextDay(SATURDAY)}T05:00:00.000Z`,
    };
    expect(await freeSlots(request, headers, space.id)).toEqual([night.startAt]);

    const partial = await request.post('/api/v1/reservations', {
      headers,
      data: {
        spaceId: space.id,
        unitId: moradorUnitId,
        startAt: night.startAt,
        endAt: `${SATURDAY}T19:00:00.000Z`,
      },
    });
    expect(partial.status()).toBe(422);

    const reserved = await request.post('/api/v1/reservations', {
      headers,
      data: { spaceId: space.id, unitId: moradorUnitId, ...night },
    });
    expect(reserved.status()).toBe(201);
    expect(await freeSlots(request, headers, space.id)).toEqual([]);
  });

  test('E2E-03 e E2E-05: pendente só é aprovada por quem tem permissão', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const spaceId = await createSpace(request, sindico, condominiumId, true);
    const morador = await login(request, E2E_EMAIL);

    const created = await request.post('/api/v1/reservations', {
      headers: authHeaders(morador, condominiumId),
      data: { spaceId, unitId: moradorUnitId, ...AFTERNOON },
    });
    expect(created.status()).toBe(201);
    const pending = (await created.json()) as ReservationBody;
    expect(pending.status).toBe('PENDING');
    expect(pending.expiresAt).toBeDefined();

    const byMorador = await request.post(`/api/v1/reservations/${pending.id}/approve`, {
      headers: authHeaders(morador, condominiumId),
    });
    expect(byMorador.status()).toBe(403);

    const bySindico = await request.post(`/api/v1/reservations/${pending.id}/approve`, {
      headers: authHeaders(sindico, condominiumId),
    });
    expect(bySindico.status()).toBe(200);
    const approved = (await bySindico.json()) as ReservationBody;
    expect(approved.status).toBe('CONFIRMED');
    expect(approved.expiresAt).toBeUndefined();

    const again = await request.post(`/api/v1/reservations/${pending.id}/approve`, {
      headers: authHeaders(sindico, condominiumId),
    });
    expect(again.status()).toBe(409);
    expect(((await again.json()) as ErrorBody).code).toBe('RESERVATION_INVALID_TRANSITION');
  });

  test('síndico rejeita pendente e o horário volta a ficar livre', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const spaceId = await createSpace(request, sindico, condominiumId, true);
    const morador = await login(request, E2E_EMAIL);
    const created = await request.post('/api/v1/reservations', {
      headers: authHeaders(morador, condominiumId),
      data: { spaceId, unitId: moradorUnitId, ...AFTERNOON },
    });
    const pending = (await created.json()) as ReservationBody;

    const rejected = await request.post(`/api/v1/reservations/${pending.id}/reject`, {
      headers: authHeaders(sindico, condominiumId),
    });
    expect(rejected.status()).toBe(200);
    expect(((await rejected.json()) as ReservationBody).status).toBe('REJECTED');

    const retry = await request.post('/api/v1/reservations', {
      headers: authHeaders(sindico, condominiumId),
      data: { spaceId, unitId: otherUnitId, ...AFTERNOON },
    });
    expect(retry.status()).toBe(201);
  });

  test('regra do espaço violada responde 422 com a regra e o campo', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const spaceId = await createSpace(request, sindico, condominiumId, false);
    const morador = await login(request, E2E_EMAIL);

    const wrongDuration = await request.post('/api/v1/reservations', {
      headers: authHeaders(morador, condominiumId),
      data: {
        spaceId,
        unitId: moradorUnitId,
        startAt: AFTERNOON.startAt,
        endAt: `${SATURDAY}T22:00:00.000Z`,
      },
    });
    expect(wrongDuration.status()).toBe(422);
    const body = (await wrongDuration.json()) as ErrorBody;
    expect(body.code).toBe('RESERVATION_POLICY_VIOLATION');
    expect(body.details?.[0].field).toBe('endAt');

    const closedHour = await request.post('/api/v1/reservations', {
      headers: authHeaders(morador, condominiumId),
      data: { spaceId, unitId: moradorUnitId, ...AFTER_CLOSING },
    });
    expect(closedHour.status()).toBe(422);
    expect(((await closedHour.json()) as ErrorBody).details?.[0].field).toBe('startAt');
  });

  test('morador não reserva para unidade sem vínculo', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const spaceId = await createSpace(request, sindico, condominiumId, false);
    const morador = await login(request, E2E_EMAIL);

    const response = await request.post('/api/v1/reservations', {
      headers: authHeaders(morador, condominiumId),
      data: { spaceId, unitId: otherUnitId, ...AFTERNOON },
    });

    expect(response.status()).toBe(403);
    expect(((await response.json()) as ErrorBody).code).toBe('RESERVATION_UNIT_NOT_ALLOWED');
  });

  test('solicitante cancela a própria reserva e o horário é liberado', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const spaceId = await createSpace(request, sindico, condominiumId, false);
    const morador = await login(request, E2E_EMAIL);
    const headers = authHeaders(morador, condominiumId);
    const created = await request.post('/api/v1/reservations', {
      headers,
      data: { spaceId, unitId: moradorUnitId, ...AFTERNOON },
    });
    const reservation = (await created.json()) as ReservationBody;
    expect(await freeSlots(request, headers, spaceId)).not.toContain(AFTERNOON.startAt);

    const cancelled = await request.post(`/api/v1/reservations/${reservation.id}/cancel`, {
      headers,
    });
    expect(cancelled.status()).toBe(200);
    expect(((await cancelled.json()) as ReservationBody).status).toBe('CANCELLED');

    expect(await freeSlots(request, headers, spaceId)).toContain(AFTERNOON.startAt);
  });

  test('E2E-04: pendente vencida expira pelo job e o horário volta à agenda', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const spaceId = await createSpace(request, sindico, condominiumId, true);
    const morador = await login(request, E2E_EMAIL);
    const headers = authHeaders(morador, condominiumId);
    const created = await request.post('/api/v1/reservations', {
      headers,
      data: { spaceId, unitId: moradorUnitId, ...AFTERNOON },
    });
    const pending = (await created.json()) as ReservationBody;
    expect(pending.status).toBe('PENDING');
    expect(await freeSlots(request, headers, spaceId)).not.toContain(AFTERNOON.startAt);

    // Adianta o prazo para o passado; quem expira é o job agendado no BullMQ, não o teste.
    const prisma = createPrisma();
    try {
      await prisma.reservation.update({
        where: { id: pending.id },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
    } finally {
      await prisma.$disconnect();
    }

    await expect
      .poll(
        async () => {
          const response = await request.get(`/api/v1/reservations/${pending.id}`, { headers });
          return ((await response.json()) as ReservationBody).status;
        },
        { timeout: 15_000, intervals: [500] },
      )
      .toBe('EXPIRED');
    expect(await freeSlots(request, headers, spaceId)).toContain(AFTERNOON.startAt);
  });

  test('E2E-06: reserva de outro tenant não é alcançável nem com id válido', async ({
    request,
  }) => {
    const prisma = createPrisma();
    let foreignReservationId: string;
    try {
      const unit = await prisma.unit.create({
        data: { condominiumId: otherCondominiumId, identifier: `EXT${tag()}` },
      });
      const outsider = await prisma.user.findUniqueOrThrow({
        where: { email: E2E_OTHER_TENANT_EMAIL },
      });
      const space = await prisma.space.create({
        data: {
          condominiumId: otherCondominiumId,
          name: `Espaço externo ${tag()}`,
          type: 'party_hall',
          capacity: 10,
          guestLimit: 5,
          reservationDuration: 240,
          minimumAdvance: 0,
          maximumAdvance: 1000,
        },
      });
      const reservation = await prisma.reservation.create({
        data: {
          condominiumId: otherCondominiumId,
          spaceId: space.id,
          unitId: unit.id,
          requestedByUserId: outsider.id,
          status: 'CONFIRMED',
          startAt: new Date(AFTERNOON.startAt),
          endAt: new Date(AFTERNOON.endAt),
        },
      });
      foreignReservationId = reservation.id;
    } finally {
      await prisma.$disconnect();
    }

    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const ownContext = await request.get(`/api/v1/reservations/${foreignReservationId}`, {
      headers: authHeaders(sindico, condominiumId),
    });
    expect(ownContext.status()).toBe(404);
    expect(((await ownContext.json()) as ErrorBody).code).toBe('RESERVATION_NOT_FOUND');

    const foreignContext = await request.get(`/api/v1/reservations/${foreignReservationId}`, {
      headers: authHeaders(sindico, otherCondominiumId),
    });
    expect(foreignContext.status()).toBe(403);
  });
});
