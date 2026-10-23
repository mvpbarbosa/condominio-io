import { beforeEach, describe, expect, it } from 'vitest';
import type { Page, PageRequest } from '../../../../core/pagination/page';
import { toPage } from '../../../../core/pagination/page';
import { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { FixedClock } from '../../../identity/application/use-cases/identity.fixtures';
import { RecordingEventPublisher } from '../../../identity/application/use-cases/invitation.fixtures';
import { Reservation } from '../../domain/entities/reservation';
import { ReservationStatus } from '../../domain/entities/reservation-status';
import {
  ReservableSpaceInactiveError,
  ReservationConflictError,
  ReservationNotFoundError,
  ReservationNotOwnedError,
  ReservationPolicyViolationError,
  ReservationUnitNotAllowedError,
} from '../../domain/errors';
import type { ReservationRules } from '../../domain/value-objects/reservation-rules';
import type { DebtReservationPolicy } from '../ports/debt-reservation-policy';
import type { ReservableSpace, ReservableSpaceCatalog } from '../ports/reservable-space-catalog';
import type { ReservationFilter, ReservationRepository } from '../ports/reservation.repository';
import type { UnitAccess } from '../ports/unit-access';
import {
  CreateReservationUseCase,
  type CreateReservationCommand,
} from './create-reservation.use-case';
import {
  CancelReservationUseCase,
  CompleteReservationsUseCase,
  ExpireReservationsUseCase,
  GetReservationUseCase,
  ListReservationsUseCase,
} from './manage-reservation.use-cases';

const TZ = 'America/Sao_Paulo';
const NOW = new Date('2026-10-01T12:00:00Z');
const START = new Date('2026-10-10T19:00:00Z');
const END = new Date('2026-10-10T23:00:00Z');

const RULES: ReservationRules = {
  capacity: 40,
  guestLimit: 30,
  approvalRequired: false,
  reservationMode: 'FIXED',
  reservationDuration: 240,
  minimumAdvance: 60,
  maximumAdvance: 60 * 24 * 30,
  cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 1440 },
};

class InMemoryReservationRepository implements ReservationRepository {
  readonly saved: Reservation[] = [];

  constructor(readonly reservations: Reservation[] = []) {}

  findByIdForCondominium(id: string, condominiumId: string): Promise<Reservation | null> {
    return Promise.resolve(
      this.reservations.find((item) => item.id === id && item.condominiumId === condominiumId) ??
        null,
    );
  }

  findPage(filter: ReservationFilter, page: PageRequest): Promise<Page<Reservation>> {
    const matching = this.reservations.filter(
      (item) =>
        item.condominiumId === filter.condominiumId &&
        (filter.allowedUnitIds === null || filter.allowedUnitIds.includes(item.unitId)),
    );
    return Promise.resolve(toPage(matching, matching.length, page));
  }

  findActiveOverlapping(spaceId: string, period: DateRange): Promise<DateRange[]> {
    return Promise.resolve(
      this.reservations
        .filter((item) => item.spaceId === spaceId && item.isActive && item.period.overlaps(period))
        .map((item) => item.period),
    );
  }

  countForUnit(unitId: string, spaceId: string, window: DateRange, statuses: ReservationStatus[]) {
    return Promise.resolve(
      this.reservations.filter(
        (item) =>
          item.unitId === unitId &&
          item.spaceId === spaceId &&
          statuses.includes(item.status) &&
          item.period.startAt >= window.startAt &&
          item.period.startAt < window.endAt,
      ).length,
    );
  }

  findExpiredPending(now: Date): Promise<Reservation[]> {
    return Promise.resolve(
      this.reservations.filter(
        (item) =>
          item.status === ReservationStatus.Pending &&
          item.expiresAt !== undefined &&
          item.expiresAt <= now,
      ),
    );
  }

  findFinishedConfirmed(now: Date): Promise<Reservation[]> {
    return Promise.resolve(
      this.reservations.filter(
        (item) => item.status === ReservationStatus.Confirmed && item.period.endAt <= now,
      ),
    );
  }

  save(reservation: Reservation): Promise<void> {
    if (!this.reservations.includes(reservation)) this.reservations.push(reservation);
    this.saved.push(reservation);
    return Promise.resolve();
  }
}

class FakeCatalog implements ReservableSpaceCatalog {
  constructor(private readonly space: ReservableSpace | null) {}

  findForReservation(): Promise<ReservableSpace | null> {
    return Promise.resolve(this.space);
  }
}

class FakeUnitAccess implements UnitAccess {
  constructor(private readonly unitsByUser: Record<string, string[]> = { 'user-1': ['unit-1'] }) {}

  unitExistsInCondominium(unitId: string): Promise<boolean> {
    return Promise.resolve(unitId.startsWith('unit-'));
  }

  unitIdsForUser(userId: string): Promise<string[]> {
    return Promise.resolve(this.unitsByUser[userId] ?? []);
  }
}

class FakeDebt implements DebtReservationPolicy {
  constructor(private readonly allows = true) {}

  allowsReservation(): Promise<boolean> {
    return Promise.resolve(this.allows);
  }
}

function space(
  overrides: Omit<Partial<ReservableSpace>, 'rules'> & { rules?: Partial<ReservationRules> } = {},
): ReservableSpace {
  return {
    id: 'space-1',
    isActive: true,
    offersSlot: () => true,
    ...overrides,
    rules: { ...RULES, ...overrides.rules },
  };
}

function existing(status: ReservationStatus, start = START, end = END, unitId = 'unit-1') {
  return Reservation.request({
    condominiumId: 'cond-1',
    spaceId: 'space-1',
    unitId,
    requestedByUserId: 'user-1',
    period: DateRange.create(start, end),
    initialStatus: status,
    pendingExpiresAt: new Date('2026-10-02T12:00:00Z'),
    now: NOW,
  });
}

const command: CreateReservationCommand = {
  condominiumId: 'cond-1',
  timeZone: TZ,
  userId: 'user-1',
  canManageReservations: false,
  spaceId: 'space-1',
  unitId: 'unit-1',
  startAt: START,
  endAt: END,
  guests: [{ name: 'Ana Souza' }],
};

function createSetup(
  options: {
    catalog?: ReservableSpace | null;
    reservations?: Reservation[];
    debtAllows?: boolean;
    now?: Date;
  } = {},
) {
  const repository = new InMemoryReservationRepository(options.reservations ?? []);
  const events = new RecordingEventPublisher();
  const useCase = new CreateReservationUseCase(
    repository,
    new FakeCatalog(options.catalog === undefined ? space() : options.catalog),
    new FakeUnitAccess(),
    new FakeDebt(options.debtAllows ?? true),
    { pendingTtlMinutes: 1440 },
    events,
    new FixedClock(options.now ?? NOW),
  );
  return { useCase, repository, events };
}

async function ruleViolated(promise: Promise<unknown>): Promise<string> {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ReservationPolicyViolationError);
  return (error as ReservationPolicyViolationError).rule;
}

describe('CreateReservationUseCase', () => {
  it('confirma direto quando o espaço não exige aprovação', async () => {
    const context = createSetup();

    const reservation = await context.useCase.execute(command);

    expect(reservation.status).toBe(ReservationStatus.Confirmed);
    expect(context.events.published.map((event) => event.name)).toEqual(['reservation.created']);
  });

  it('fica pendente com prazo quando o espaço exige aprovação (RN-041, RN-042)', async () => {
    const context = createSetup({ catalog: space({ rules: { approvalRequired: true } }) });

    const reservation = await context.useCase.execute(command);

    expect(reservation.status).toBe(ReservationStatus.Pending);
    expect(reservation.expiresAt).toEqual(new Date('2026-10-02T12:00:00Z'));
  });

  it('recusa unidade sem vínculo do morador (RN-037)', async () => {
    const context = createSetup();

    await expect(context.useCase.execute({ ...command, unitId: 'unit-9' })).rejects.toBeInstanceOf(
      ReservationUnitNotAllowedError,
    );
  });

  it('administrador reserva para qualquer unidade do condomínio', async () => {
    const context = createSetup();

    await expect(
      context.useCase.execute({ ...command, unitId: 'unit-9', canManageReservations: true }),
    ).resolves.toBeDefined();
  });

  it('recusa espaço inativo', async () => {
    const context = createSetup({ catalog: space({ isActive: false }) });

    await expect(context.useCase.execute(command)).rejects.toBeInstanceOf(
      ReservableSpaceInactiveError,
    );
  });

  it('aplica cada policy do espaço', async () => {
    expect(
      await ruleViolated(
        createSetup({ catalog: space({ rules: { guestLimit: 0 } }) }).useCase.execute(command),
      ),
    ).toBe('capacity');
    expect(
      await ruleViolated(
        createSetup({ now: new Date('2026-10-10T18:30:00Z') }).useCase.execute(command),
      ),
    ).toBe('advance');
    expect(
      await ruleViolated(
        createSetup().useCase.execute({ ...command, endAt: new Date('2026-10-10T22:00:00Z') }),
      ),
    ).toBe('duration');
    expect(
      await ruleViolated(
        createSetup({ catalog: space({ offersSlot: () => false }) }).useCase.execute(command),
      ),
    ).toBe('schedule');
    expect(await ruleViolated(createSetup({ debtAllows: false }).useCase.execute(command))).toBe(
      'debt',
    );
  });

  it('conta o limite no mês local da reserva (RN-038)', async () => {
    const sameMonth = existing(
      ReservationStatus.Confirmed,
      new Date('2026-10-03T19:00:00Z'),
      new Date('2026-10-03T23:00:00Z'),
    );
    const cancelled = existing(
      ReservationStatus.Cancelled,
      new Date('2026-10-04T19:00:00Z'),
      new Date('2026-10-04T23:00:00Z'),
    );
    const limited = space({ rules: { reservationLimit: 1 } });

    expect(
      await ruleViolated(
        createSetup({ catalog: limited, reservations: [sameMonth] }).useCase.execute(command),
      ),
    ).toBe('limit');
    await expect(
      createSetup({ catalog: limited, reservations: [cancelled] }).useCase.execute(command),
    ).resolves.toBeDefined();
  });

  it('recusa conflito com reserva ativa e aceita horário de reserva cancelada', async () => {
    await expect(
      createSetup({ reservations: [existing(ReservationStatus.Pending)] }).useCase.execute(command),
    ).rejects.toBeInstanceOf(ReservationConflictError);
    await expect(
      createSetup({ reservations: [existing(ReservationStatus.Cancelled)] }).useCase.execute(
        command,
      ),
    ).resolves.toBeDefined();
  });
});

describe('CancelReservationUseCase', () => {
  let repository: InMemoryReservationRepository;
  let reservation: Reservation;

  beforeEach(() => {
    reservation = existing(ReservationStatus.Confirmed);
    repository = new InMemoryReservationRepository([reservation]);
  });

  function cancel(userId: string, administrative: boolean, now = NOW) {
    return new CancelReservationUseCase(
      repository,
      new FakeCatalog(space()),
      new RecordingEventPublisher(),
      new FixedClock(now),
    ).execute({ condominiumId: 'cond-1', reservationId: reservation.id, userId, administrative });
  }

  it('solicitante cancela dentro da antecedência', async () => {
    const cancelled = await cancel('user-1', false);

    expect(cancelled.status).toBe(ReservationStatus.Cancelled);
  });

  it('outro morador não cancela reserva alheia', async () => {
    await expect(cancel('user-2', false)).rejects.toBeInstanceOf(ReservationNotOwnedError);
  });

  it('solicitante não cancela em cima da hora; administrador sim', async () => {
    const lastMinute = new Date('2026-10-10T18:00:00Z');

    expect(await ruleViolated(cancel('user-1', false, lastMinute))).toBe('cancellation');
    await expect(cancel('admin-1', true, lastMinute)).resolves.toBeDefined();
  });
});

describe('ListReservationsUseCase e GetReservationUseCase', () => {
  it('morador vê só as reservas das próprias unidades', async () => {
    const own = existing(ReservationStatus.Confirmed);
    const other = existing(ReservationStatus.Confirmed, START, END, 'unit-2');
    const repository = new InMemoryReservationRepository([own, other]);
    const units = new FakeUnitAccess();

    const page = await new ListReservationsUseCase(repository, units).execute(
      { condominiumId: 'cond-1', userId: 'user-3', canSeeAll: false },
      { page: 1, limit: 20 },
    );
    expect(page.meta.total).toBe(0);

    const mine = await new ListReservationsUseCase(repository, units).execute(
      { condominiumId: 'cond-1', userId: 'user-1', canSeeAll: false },
      { page: 1, limit: 20 },
    );
    expect(mine.data.map((item) => item.id)).toEqual([own.id]);
  });

  it('reserva fora do escopo responde como inexistente', async () => {
    const other = existing(ReservationStatus.Confirmed, START, END, 'unit-2');
    const useCase = new GetReservationUseCase(
      new InMemoryReservationRepository([other]),
      new FakeUnitAccess({ 'user-3': ['unit-1'] }),
    );

    await expect(
      useCase.execute({
        condominiumId: 'cond-1',
        reservationId: other.id,
        userId: 'user-3',
        canSeeAll: false,
      }),
    ).rejects.toBeInstanceOf(ReservationNotFoundError);
  });
});

describe('ExpireReservationsUseCase', () => {
  it('expira as pendentes vencidas e é idempotente (docs/05)', async () => {
    const pending = existing(ReservationStatus.Pending);
    const confirmed = existing(
      ReservationStatus.Confirmed,
      new Date('2026-10-11T19:00:00Z'),
      new Date('2026-10-11T23:00:00Z'),
    );
    const repository = new InMemoryReservationRepository([pending, confirmed]);
    const events = new RecordingEventPublisher();
    pending.pullDomainEvents();
    confirmed.pullDomainEvents();
    const useCase = new ExpireReservationsUseCase(
      repository,
      events,
      new FixedClock(new Date('2026-10-02T12:00:00Z')),
    );

    expect(await useCase.execute()).toBe(1);
    expect(await useCase.execute()).toBe(0);
    expect(pending.status).toBe(ReservationStatus.Expired);
    expect(confirmed.status).toBe(ReservationStatus.Confirmed);
    expect(events.published.map((event) => event.name)).toEqual(['reservation.expired']);
  });
});

describe('CompleteReservationsUseCase', () => {
  it('conclui confirmadas que terminaram e não mexe nas demais', async () => {
    const finished = existing(ReservationStatus.Confirmed);
    const future = existing(
      ReservationStatus.Confirmed,
      new Date('2026-10-20T19:00:00Z'),
      new Date('2026-10-20T23:00:00Z'),
    );
    const pending = existing(ReservationStatus.Pending);
    const repository = new InMemoryReservationRepository([finished, future, pending]);
    const useCase = new CompleteReservationsUseCase(
      repository,
      new FixedClock(new Date('2026-10-11T00:00:00Z')),
    );

    expect(await useCase.execute()).toBe(1);
    expect(await useCase.execute()).toBe(0);
    expect(finished.status).toBe(ReservationStatus.Completed);
    expect(future.status).toBe(ReservationStatus.Confirmed);
    expect(pending.status).toBe(ReservationStatus.Pending);
  });
});
