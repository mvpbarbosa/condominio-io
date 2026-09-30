import type { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../src/core/config/env.validation';
import { PrismaService } from '../../src/core/database/prisma.service';
import { EventEmitterDomainEventPublisher } from '../../src/core/events/event-emitter-domain-event-publisher';
import { PrismaUnitRepository } from '../../src/modules/condominium/infrastructure/prisma/prisma-unit.repository';
import { FixedClock } from '../../src/modules/identity/application/use-cases/identity.fixtures';
import { PrismaPersonUnitRepository } from '../../src/modules/people/infrastructure/prisma/prisma-person-unit.repository';
import type { ReservationRepository } from '../../src/modules/reservation/application/ports/reservation.repository';
import {
  CreateReservationUseCase,
  type CreateReservationCommand,
} from '../../src/modules/reservation/application/use-cases/create-reservation.use-case';
import {
  CompleteReservationsUseCase,
  ExpireReservationsUseCase,
} from '../../src/modules/reservation/application/use-cases/manage-reservation.use-cases';
import { Reservation } from '../../src/modules/reservation/domain/entities/reservation';
import {
  COUNTED_STATUSES,
  ReservationStatus,
} from '../../src/modules/reservation/domain/entities/reservation-status';
import { ReservationConflictError } from '../../src/modules/reservation/domain/errors';
import { AlwaysAllowDebtPolicy } from '../../src/modules/reservation/infrastructure/always-allow-debt.policy';
import { PeopleUnitAccessAdapter } from '../../src/modules/reservation/infrastructure/people-unit-access.adapter';
import {
  PrismaReservationRepository,
  spaceWriteLockKey,
} from '../../src/modules/reservation/infrastructure/prisma/prisma-reservation.repository';
import { SpaceCatalogAdapter } from '../../src/modules/reservation/infrastructure/space-catalog.adapter';
import { Space } from '../../src/modules/space/domain/entities/space';
import { PrismaSpaceRepository } from '../../src/modules/space/infrastructure/prisma/prisma-space.repository';
import { DateRange } from '../../src/shared/domain/value-objects/date-range';
import { TEST_DATABASE_URL, truncateAllTables } from './support/database';

const config = {
  get: () => TEST_DATABASE_URL,
} as unknown as ConfigService<EnvironmentVariables, true>;

const prisma = new PrismaService(config);
const reservations = new PrismaReservationRepository(prisma);
const spaces = new PrismaSpaceRepository(prisma);
const catalog = new SpaceCatalogAdapter(spaces);
const unitAccess = new PeopleUnitAccessAdapter(
  new PrismaUnitRepository(prisma),
  new PrismaPersonUnitRepository(prisma),
);
const events = new EventEmitterDomainEventPublisher(new EventEmitter2());

// Simula a janela de corrida: a checagem de aplicação não enxerga a reserva concorrente.
class BlindOverlapRepository extends PrismaReservationRepository {
  override findActiveOverlapping(): Promise<DateRange[]> {
    return Promise.resolve([]);
  }
}

// 05/01/2030 é sábado. O espaço abre das 10h às 22h de Brasília (13h às 01h UTC).
const NOW = new Date('2030-01-01T12:00:00Z');
const SATURDAY_AFTERNOON = {
  startAt: new Date('2030-01-05T17:00:00Z'),
  endAt: new Date('2030-01-05T21:00:00Z'),
};

function createUseCase(
  repository: ReservationRepository = reservations,
  now: Date = NOW,
): CreateReservationUseCase {
  return new CreateReservationUseCase(
    repository,
    catalog,
    unitAccess,
    new AlwaysAllowDebtPolicy(),
    { pendingTtlMinutes: 60 },
    events,
    new FixedClock(now),
  );
}

interface Context {
  condominiumId: string;
  spaceId: string;
  unitId: string;
  otherUnitId: string;
  userId: string;
}

async function seed(label: string, approvalRequired = false): Promise<Context> {
  const tenant = await prisma.tenant.create({ data: { name: `Tenant ${label}` } });
  const condominium = await prisma.condominium.create({
    data: {
      tenantId: tenant.id,
      name: `Residencial ${label}`,
      legalName: `Residencial ${label} LTDA`,
      document: `doc-${label}`,
      address: {},
    },
  });
  const unit = await prisma.unit.create({
    data: { condominiumId: condominium.id, identifier: '101' },
  });
  const otherUnit = await prisma.unit.create({
    data: { condominiumId: condominium.id, identifier: '102' },
  });
  const person = await prisma.person.create({
    data: { tenantId: tenant.id, fullName: `Morador ${label}` },
  });
  const user = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      personId: person.id,
      email: `morador-${label}@condominio.io`,
      status: 'ACTIVE',
    },
  });
  await prisma.personUnit.create({
    data: {
      personId: person.id,
      unitId: unit.id,
      relationType: 'RESIDENT',
      startDate: new Date('2029-01-01T00:00:00Z'),
    },
  });

  const space = Space.create({
    condominiumId: condominium.id,
    name: 'Salão',
    type: 'party_hall',
    rules: {
      capacity: 40,
      guestLimit: 30,
      approvalRequired,
      reservationDuration: 240,
      minimumAdvance: 60,
      maximumAdvance: 525_600,
      cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 1440 },
      reservationLimit: 2,
    },
  });
  space.replaceSchedule([{ weekday: 6, startTime: '10:00', endTime: '22:00' }]);
  await spaces.save(space);

  return {
    condominiumId: condominium.id,
    spaceId: space.id,
    unitId: unit.id,
    otherUnitId: otherUnit.id,
    userId: user.id,
  };
}

function command(context: Context, overrides: Partial<CreateReservationCommand> = {}) {
  return {
    condominiumId: context.condominiumId,
    timeZone: 'America/Sao_Paulo',
    userId: context.userId,
    canManageReservations: false,
    spaceId: context.spaceId,
    unitId: context.unitId,
    ...SATURDAY_AFTERNOON,
    guests: [{ name: 'Ana Souza', phone: '(11) 91234-5678' }],
    visitorVehicles: [{ plate: 'abc-1d23', model: 'Onix' }],
    ...overrides,
  };
}

describe('reservas no Postgres', () => {
  beforeEach(async () => {
    await truncateAllTables(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('grava a reserva com convidados e veículos e recupera o aggregate', async () => {
    const context = await seed('a');

    const created = await createUseCase().execute(command(context));
    const found = await reservations.findByIdForCondominium(created.id, context.condominiumId);

    expect(found?.status).toBe(ReservationStatus.Confirmed);
    expect(found?.period.startAt).toEqual(SATURDAY_AFTERNOON.startAt);
    expect(found?.guests.map((guest) => [guest.name, guest.phone])).toEqual([
      ['Ana Souza', '+5511912345678'],
    ]);
    expect(found?.visitorVehicles.map((vehicle) => vehicle.plate.value)).toEqual(['ABC1D23']);
    const row = await prisma.reservation.findUniqueOrThrow({ where: { id: created.id } });
    expect(row.guestCount).toBe(1);
  });

  it('a constraint do banco barra a sobreposição mesmo sem a checagem de aplicação', async () => {
    const context = await seed('b');
    await createUseCase().execute(command(context));

    const blind = new BlindOverlapRepository(prisma);

    await expect(
      createUseCase(blind).execute(
        // Com a grade, conflito só acontece no mesmo horário: outra unidade, mesmo slot.
        command(context, { unitId: context.otherUnitId, canManageReservations: true }),
      ),
    ).rejects.toBeInstanceOf(ReservationConflictError);
    expect(await prisma.reservation.count()).toBe(1);
  });

  it('duas reservas simultâneas do mesmo horário: uma entra, a outra recebe conflito', async () => {
    const context = await seed('c');

    const results = await Promise.allSettled([
      createUseCase().execute(command(context)),
      createUseCase().execute(
        command(context, { unitId: context.otherUnitId, canManageReservations: true }),
      ),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult | undefined)?.reason).toBeInstanceOf(
      ReservationConflictError,
    );
    expect(await prisma.reservation.count()).toBe(1);
  });

  // Sem a trava, duas gravações simultâneas podem se esperar na checagem da constraint e uma sai
  // com deadlock (40P01) em vez de conflito. A corrida é rara demais para um teste determinístico,
  // então o teste confere que a gravação espera a trava do espaço.
  it('gravação espera a trava do espaço, que põe em fila as gravações concorrentes', async () => {
    const context = await seed('e');
    let release!: () => void;
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    let taken!: () => void;
    const locked = new Promise<void>((resolve) => {
      taken = resolve;
    });
    const holder = prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${spaceWriteLockKey(context.spaceId)}, 0))`;
        taken();
        await released;
      },
      { timeout: 15_000 },
    );
    await locked;

    let saved = false;
    const saving = createUseCase()
      .execute(command(context))
      .then(() => {
        saved = true;
      });
    await expect
      .poll(async () => {
        const [row] = await prisma.$queryRaw<{ waiting: number }[]>`
          SELECT count(*)::int AS waiting FROM pg_locks
          WHERE locktype = 'advisory' AND NOT granted
            AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`;
        return row?.waiting;
      })
      .toBe(1);
    expect(saved).toBe(false);

    release();
    await holder;
    await saving;
    expect(saved).toBe(true);
    expect(await prisma.reservation.count()).toBe(1);
  });

  it('reserva cancelada libera o horário, porque só as ativas entram na constraint', async () => {
    const context = await seed('d');
    const first = await createUseCase().execute(command(context));
    first.cancel(NOW);
    await reservations.save(first);

    await expect(
      createUseCase().execute(
        command(context, { unitId: context.otherUnitId, canManageReservations: true }),
      ),
    ).resolves.toBeDefined();
  });

  it('expira a pendente vencida uma vez só e libera o horário (RN-043)', async () => {
    const context = await seed('e', true);
    const pending = await createUseCase().execute(command(context));
    expect(pending.status).toBe(ReservationStatus.Pending);

    const later = new Date(NOW.getTime() + 61 * 60_000);
    const expire = new ExpireReservationsUseCase(reservations, events, new FixedClock(later));
    expect(await expire.execute()).toBe(1);
    expect(await expire.execute()).toBe(0);

    const stored = await prisma.reservation.findUniqueOrThrow({ where: { id: pending.id } });
    expect(stored.status).toBe('EXPIRED');
    expect(stored.expiresAt).toBeNull();
    await expect(
      createUseCase(reservations, later).execute(
        command(context, { unitId: context.otherUnitId, canManageReservations: true }),
      ),
    ).resolves.toBeDefined();
  });

  it('conclui a confirmada depois do fim, uma vez só, e mantém a futura', async () => {
    const context = await seed('h');
    const done = await createUseCase().execute(command(context));
    const upcoming = await createUseCase().execute(
      command(context, {
        startAt: new Date('2030-01-12T17:00:00Z'),
        endAt: new Date('2030-01-12T21:00:00Z'),
      }),
    );

    const afterFirst = new Date('2030-01-05T21:00:00Z');
    const complete = new CompleteReservationsUseCase(reservations, new FixedClock(afterFirst));
    expect(await complete.execute()).toBe(1);
    expect(await complete.execute()).toBe(0);

    const rows = await prisma.reservation.findMany({
      where: { id: { in: [done.id, upcoming.id] } },
    });
    expect(Object.fromEntries(rows.map((row) => [row.id, row.status]))).toEqual({
      [done.id]: 'COMPLETED',
      [upcoming.id]: 'CONFIRMED',
    });
  });

  it('conta as reservas da unidade no mês só com os estados que valem para o limite', async () => {
    const context = await seed('f');
    const window = DateRange.create(
      new Date('2030-01-01T03:00:00Z'),
      new Date('2030-02-01T03:00:00Z'),
    );
    const save = (start: string, status: ReservationStatus) =>
      reservations.save(
        Reservation.request({
          condominiumId: context.condominiumId,
          spaceId: context.spaceId,
          unitId: context.unitId,
          requestedByUserId: context.userId,
          period: DateRange.create(
            new Date(start),
            new Date(new Date(start).getTime() + 240 * 60_000),
          ),
          initialStatus: status,
          now: NOW,
        }),
      );
    await save('2030-01-05T13:00:00Z', ReservationStatus.Confirmed);
    await save('2030-01-12T13:00:00Z', ReservationStatus.Cancelled);
    await save('2030-02-02T13:00:00Z', ReservationStatus.Confirmed);

    expect(
      await reservations.countForUnit(context.unitId, context.spaceId, window, COUNTED_STATUSES),
    ).toBe(1);
  });

  it('lista só as reservas das unidades permitidas', async () => {
    const context = await seed('g');
    await createUseCase().execute(command(context));
    await createUseCase().execute(
      command(context, {
        unitId: context.otherUnitId,
        canManageReservations: true,
        startAt: new Date('2030-01-05T13:00:00Z'),
        endAt: new Date('2030-01-05T17:00:00Z'),
      }),
    );

    const all = await reservations.findPage(
      { condominiumId: context.condominiumId, allowedUnitIds: null },
      { page: 1, limit: 20 },
    );
    const own = await reservations.findPage(
      { condominiumId: context.condominiumId, allowedUnitIds: [context.unitId] },
      { page: 1, limit: 20 },
    );

    expect(all.data.map((item) => item.period.startAt.toISOString())).toEqual([
      '2030-01-05T13:00:00.000Z',
      '2030-01-05T17:00:00.000Z',
    ]);
    expect(own.data.map((item) => item.unitId)).toEqual([context.unitId]);
  });
});
