import { describe, expect, it } from 'vitest';
import type { Page, PageRequest } from '../../../../core/pagination/page';
import { toPage } from '../../../../core/pagination/page';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { FixedClock } from '../../../identity/application/use-cases/identity.fixtures';
import { Space, SpaceStatus } from '../../domain/entities/space';
import {
  SpaceBlockConflictError,
  SpaceNameTakenError,
  SpaceNotFoundError,
} from '../../domain/errors';
import { ReservationMode, type SpaceRules } from '../../domain/value-objects/space-rules';
import type { ReservationOccupancy } from '../ports/reservation-occupancy';
import type { SpaceFilter, SpaceRepository } from '../ports/space.repository';
import { GetAvailabilityUseCase } from './get-availability.use-case';
import {
  BlockSpaceUseCase,
  CreateSpaceUseCase,
  UpdateSpaceUseCase,
} from './manage-space.use-cases';

const TZ = 'America/Sao_Paulo';
const NOW = new Date('2026-10-01T12:00:00Z');
const SATURDAY = '2026-10-10';

const RULES: SpaceRules = {
  capacity: 40,
  guestLimit: 30,
  approvalRequired: false,
  reservationMode: ReservationMode.Fixed,
  reservationDuration: 120,
  minimumAdvance: 60,
  maximumAdvance: 60 * 24 * 30,
  cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 1440 },
};

class InMemorySpaceRepository implements SpaceRepository {
  readonly saved: Space[] = [];

  constructor(private readonly spaces: Space[] = []) {}

  findByIdForCondominium(id: string, condominiumId: string): Promise<Space | null> {
    const found = this.spaces.find(
      (space) => space.id === id && space.condominiumId === condominiumId,
    );
    return Promise.resolve(found ?? null);
  }

  findPage(filter: SpaceFilter, page: PageRequest): Promise<Page<Space>> {
    const matching = this.spaces.filter((space) => space.condominiumId === filter.condominiumId);
    return Promise.resolve(toPage(matching, matching.length, page));
  }

  existsWithName(condominiumId: string, name: string, exceptId?: string): Promise<boolean> {
    return Promise.resolve(
      this.spaces.some(
        (space) =>
          space.condominiumId === condominiumId &&
          space.name.toLowerCase() === name.toLowerCase() &&
          space.id !== exceptId,
      ),
    );
  }

  save(space: Space): Promise<void> {
    if (!this.spaces.includes(space)) this.spaces.push(space);
    this.saved.push(space);
    return Promise.resolve();
  }
}

class FakeOccupancy implements ReservationOccupancy {
  constructor(private readonly occupied: DateRange[] = []) {}

  findOccupied(_spaceId: string, window: DateRange): Promise<DateRange[]> {
    return Promise.resolve(this.occupied.filter((range) => range.overlaps(window)));
  }
}

function hall(id = 'space-1'): Space {
  const space = Space.create({
    id,
    condominiumId: 'cond-1',
    name: 'Salão',
    type: 'party_hall',
    rules: RULES,
    now: NOW,
  });
  space.replaceSchedule([{ weekday: 6, startTime: '10:00', endTime: '18:00' }]);
  return space;
}

function at(time: string): Date {
  return new Date(`${SATURDAY}T${time}:00Z`);
}

describe('CreateSpaceUseCase', () => {
  it('cria com a grade informada', async () => {
    const repository = new InMemorySpaceRepository();
    const useCase = new CreateSpaceUseCase(repository, new FixedClock(NOW));

    const space = await useCase.execute({
      condominiumId: 'cond-1',
      name: 'Churrasqueira',
      type: 'grill',
      rules: RULES,
      schedule: [{ weekday: 0, startTime: '10:00', endTime: '16:00' }],
    });

    expect(space.schedule).toHaveLength(1);
    expect(repository.saved).toHaveLength(1);
  });

  it('recusa nome repetido no condomínio, sem diferenciar maiúsculas', async () => {
    const useCase = new CreateSpaceUseCase(
      new InMemorySpaceRepository([hall()]),
      new FixedClock(NOW),
    );

    await expect(
      useCase.execute({ condominiumId: 'cond-1', name: 'SALÃO', type: 'party_hall', rules: RULES }),
    ).rejects.toBeInstanceOf(SpaceNameTakenError);
  });
});

describe('UpdateSpaceUseCase', () => {
  it('desativa e ajusta regra sem mexer no resto', async () => {
    const repository = new InMemorySpaceRepository([hall()]);
    const useCase = new UpdateSpaceUseCase(repository);

    const space = await useCase.execute({
      condominiumId: 'cond-1',
      spaceId: 'space-1',
      status: SpaceStatus.Inactive,
      rules: { approvalRequired: true },
    });

    expect(space.isActive).toBe(false);
    expect(space.rules.approvalRequired).toBe(true);
    expect(space.rules.capacity).toBe(40);
  });

  it('não encontra espaço de outro condomínio, mesmo com id válido', async () => {
    const useCase = new UpdateSpaceUseCase(new InMemorySpaceRepository([hall()]));

    await expect(
      useCase.execute({ condominiumId: 'cond-2', spaceId: 'space-1', name: 'Outro' }),
    ).rejects.toBeInstanceOf(SpaceNotFoundError);
  });
});

describe('BlockSpaceUseCase', () => {
  it('bloqueia período livre', async () => {
    const repository = new InMemorySpaceRepository([hall()]);
    const useCase = new BlockSpaceUseCase(repository, new FakeOccupancy(), new FixedClock(NOW));

    const block = await useCase.execute({
      condominiumId: 'cond-1',
      spaceId: 'space-1',
      userId: 'user-1',
      startAt: at('14:00'),
      endAt: at('16:00'),
      reason: 'Dedetização',
    });

    expect(block.createdBy).toBe('user-1');
    expect(repository.saved[0].blocks).toHaveLength(1);
  });

  it('recusa bloqueio por cima de reserva ativa', async () => {
    const repository = new InMemorySpaceRepository([hall()]);
    const occupancy = new FakeOccupancy([DateRange.create(at('15:00'), at('17:00'))]);
    const useCase = new BlockSpaceUseCase(repository, occupancy, new FixedClock(NOW));

    await expect(
      useCase.execute({
        condominiumId: 'cond-1',
        spaceId: 'space-1',
        userId: 'user-1',
        startAt: at('14:00'),
        endAt: at('16:00'),
        reason: 'Dedetização',
      }),
    ).rejects.toBeInstanceOf(SpaceBlockConflictError);
    expect(repository.saved).toHaveLength(0);
  });
});

describe('GetAvailabilityUseCase', () => {
  it('desconta reservas e devolve horários do tamanho da reserva', async () => {
    // Sábado das 10h às 18h em Brasília = 13h às 21h UTC; reserva ativa das 15h às 17h UTC.
    const useCase = new GetAvailabilityUseCase(
      new InMemorySpaceRepository([hall()]),
      new FakeOccupancy([DateRange.create(at('15:00'), at('17:00'))]),
      new FixedClock(NOW),
    );

    const availability = await useCase.execute({
      condominiumId: 'cond-1',
      spaceId: 'space-1',
      date: SATURDAY,
      timeZone: TZ,
    });

    expect(availability.openWindows.map((range) => range.startAt.toISOString())).toEqual([
      '2026-10-10T13:00:00.000Z',
    ]);
    expect(
      availability.freeWindows.map((range) => [
        range.startAt.toISOString(),
        range.endAt.toISOString(),
      ]),
    ).toEqual([
      ['2026-10-10T13:00:00.000Z', '2026-10-10T15:00:00.000Z'],
      ['2026-10-10T17:00:00.000Z', '2026-10-10T21:00:00.000Z'],
    ]);
    expect(availability.slots.map((slot) => slot.startAt.toISOString())).toEqual([
      '2026-10-10T13:00:00.000Z',
      '2026-10-10T17:00:00.000Z',
      '2026-10-10T19:00:00.000Z',
    ]);
  });

  it('esconde horários fora da antecedência permitida', async () => {
    const useCase = new GetAvailabilityUseCase(
      new InMemorySpaceRepository([hall()]),
      new FakeOccupancy(),
      new FixedClock(new Date('2026-10-10T13:30:00Z')),
    );

    const availability = await useCase.execute({
      condominiumId: 'cond-1',
      spaceId: 'space-1',
      date: SATURDAY,
      timeZone: TZ,
    });

    // Às 13h30 UTC, o horário das 13h já passou; o das 15h está a 90 min, acima do mínimo de 60.
    expect(availability.slots.map((slot) => slot.startAt.toISOString())).toEqual([
      '2026-10-10T15:00:00.000Z',
      '2026-10-10T17:00:00.000Z',
      '2026-10-10T19:00:00.000Z',
    ]);
  });

  it('recusa data fora do formato', async () => {
    const useCase = new GetAvailabilityUseCase(
      new InMemorySpaceRepository([hall()]),
      new FakeOccupancy(),
      new FixedClock(NOW),
    );

    await expect(
      useCase.execute({
        condominiumId: 'cond-1',
        spaceId: 'space-1',
        date: '10/10/2026',
        timeZone: TZ,
      }),
    ).rejects.toBeInstanceOf(InvalidValueError);
  });
});
