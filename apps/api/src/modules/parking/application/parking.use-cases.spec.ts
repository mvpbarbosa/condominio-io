import { describe, expect, it } from 'vitest';
import type { Page, PageRequest } from '../../../core/pagination/page';
import { FixedClock } from '../../identity/application/use-cases/identity.fixtures';
import { RecordingEventPublisher } from '../../identity/application/use-cases/invitation.fixtures';
import type { ParkingSpace, Vehicle } from '../domain/entities';
import {
  ParkingSpaceIdentifierTakenError,
  ParkingSpaceNotFoundError,
  UnitNotFoundError,
  VehicleAlreadyRegisteredError,
  VehicleNotFoundError,
  VehicleUnitNotAllowedError,
} from '../domain/errors';
import {
  AssignParkingSpaceUseCase,
  CreateParkingSpaceUseCase,
  ListUnitVehiclesUseCase,
  RegisterVehicleUseCase,
  RemoveVehicleUseCase,
} from './parking.use-cases';
import type {
  ParkingSpaceRepository,
  ParkingSpaceView,
  UnitAccess,
  VehicleRepository,
} from './ports';

const NOW = new Date('2026-09-30T12:00:00Z');

class InMemorySpaces implements ParkingSpaceRepository {
  readonly byId = new Map<string, ParkingSpace>();

  findById(id: string, condominiumId: string): Promise<ParkingSpace | null> {
    const space = this.byId.get(id);
    return Promise.resolve(space?.condominiumId === condominiumId ? space : null);
  }

  existsWithIdentifier(condominiumId: string, identifier: string): Promise<boolean> {
    return Promise.resolve(
      [...this.byId.values()].some(
        (space) => space.condominiumId === condominiumId && space.identifier === identifier,
      ),
    );
  }

  findPage(_filter: unknown, _page: PageRequest): Promise<Page<ParkingSpaceView>> {
    return Promise.reject(new Error('não usado'));
  }

  save(space: ParkingSpace): Promise<void> {
    this.byId.set(space.id, space);
    return Promise.resolve();
  }
}

class InMemoryVehicles implements VehicleRepository {
  readonly byId = new Map<string, Vehicle>();

  findById(id: string, unitId: string): Promise<Vehicle | null> {
    const vehicle = this.byId.get(id);
    return Promise.resolve(vehicle?.unitId === unitId ? vehicle : null);
  }

  findByUnit(unitId: string): Promise<Vehicle[]> {
    return Promise.resolve([...this.byId.values()].filter((vehicle) => vehicle.unitId === unitId));
  }

  existsWithPlate(unitId: string, plate: string): Promise<boolean> {
    return Promise.resolve(
      [...this.byId.values()].some(
        (vehicle) => vehicle.unitId === unitId && vehicle.plate.value === plate,
      ),
    );
  }

  save(vehicle: Vehicle): Promise<void> {
    this.byId.set(vehicle.id, vehicle);
    return Promise.resolve();
  }

  delete(vehicle: Vehicle): Promise<void> {
    this.byId.delete(vehicle.id);
    return Promise.resolve();
  }
}

// cond-1 tem as unidades 101 e 102; a moradora tem vínculo aberto só com a 101.
const units: UnitAccess = {
  unitExistsInCondominium: (unitId, condominiumId) =>
    Promise.resolve(condominiumId === 'cond-1' && ['unit-101', 'unit-102'].includes(unitId)),
  unitIdsForUser: (userId) => Promise.resolve(userId === 'moradora' ? ['unit-101'] : []),
};

function setup() {
  const spaces = new InMemorySpaces();
  const vehicles = new InMemoryVehicles();
  const events = new RecordingEventPublisher();
  const clock = new FixedClock(NOW);
  return {
    spaces,
    vehicles,
    events,
    createSpace: new CreateParkingSpaceUseCase(spaces, units, events, clock),
    assignSpace: new AssignParkingSpaceUseCase(spaces, units, events, clock),
    register: new RegisterVehicleUseCase(vehicles, units, events, clock),
    list: new ListUnitVehiclesUseCase(vehicles, units),
    remove: new RemoveVehicleUseCase(vehicles, units, events, clock),
  };
}

const moradora = (unitId = 'unit-101') => ({
  condominiumId: 'cond-1',
  unitId,
  userId: 'moradora',
  canManageVehicles: false,
});

describe('vagas', () => {
  it('cria a vaga ligada à unidade e recusa identificador repetido no condomínio', async () => {
    const context = setup();

    const space = await context.createSpace.execute({
      condominiumId: 'cond-1',
      identifier: 'g-01',
      unitId: 'unit-101',
    });

    expect(space.identifier).toBe('G-01');
    await expect(
      context.createSpace.execute({ condominiumId: 'cond-1', identifier: 'G-01' }),
    ).rejects.toBeInstanceOf(ParkingSpaceIdentifierTakenError);
  });

  it('recusa unidade de outro condomínio', async () => {
    const context = setup();

    await expect(
      context.createSpace.execute({
        condominiumId: 'cond-1',
        identifier: 'G-02',
        unitId: 'unit-x',
      }),
    ).rejects.toBeInstanceOf(UnitNotFoundError);
  });

  it('troca a unidade da vaga, devolve ao condomínio e não alcança vaga de outro condomínio', async () => {
    const context = setup();
    const space = await context.createSpace.execute({
      condominiumId: 'cond-1',
      identifier: 'G-01',
    });

    await context.assignSpace.execute({
      condominiumId: 'cond-1',
      parkingSpaceId: space.id,
      unitId: 'unit-102',
    });
    const released = await context.assignSpace.execute({
      condominiumId: 'cond-1',
      parkingSpaceId: space.id,
      unitId: null,
    });

    expect(released.unitId).toBeUndefined();
    await expect(
      context.assignSpace.execute({
        condominiumId: 'cond-2',
        parkingSpaceId: space.id,
        unitId: null,
      }),
    ).rejects.toBeInstanceOf(ParkingSpaceNotFoundError);
  });
});

describe('veículos', () => {
  it('moradora cadastra na própria unidade e a placa não se repete nela (RN-027)', async () => {
    const context = setup();

    await context.register.execute({ ...moradora(), plate: 'abc-1d23', model: 'Onix' });

    await expect(
      context.register.execute({ ...moradora(), plate: 'ABC1D23' }),
    ).rejects.toBeInstanceOf(VehicleAlreadyRegisteredError);
    expect(context.events.published.map((event) => event.name)).toEqual([
      'parking.vehicle.registered',
    ]);
  });

  it('moradora não cadastra nem vê veículo de unidade sem vínculo (RN-022)', async () => {
    const context = setup();

    await expect(
      context.register.execute({ ...moradora('unit-102'), plate: 'ABC1234' }),
    ).rejects.toBeInstanceOf(VehicleUnitNotAllowedError);
    await expect(context.list.execute(moradora('unit-102'))).rejects.toBeInstanceOf(
      VehicleUnitNotAllowedError,
    );
  });

  it('quem gere moradores cadastra em qualquer unidade do condomínio', async () => {
    const context = setup();
    const admin = { ...moradora('unit-102'), userId: 'sindico', canManageVehicles: true };

    await context.register.execute({ ...admin, plate: 'ABC1234' });

    expect(await context.list.execute(admin)).toHaveLength(1);
  });

  it('remove o veículo da unidade e publica a remoção', async () => {
    const context = setup();
    const vehicle = await context.register.execute({ ...moradora(), plate: 'ABC1234' });

    await context.remove.execute({ ...moradora(), vehicleId: vehicle.id });

    expect(await context.list.execute(moradora())).toEqual([]);
    expect(context.events.published.map((event) => event.name)).toEqual([
      'parking.vehicle.registered',
      'parking.vehicle.removed',
    ]);
    await expect(
      context.remove.execute({ ...moradora(), vehicleId: vehicle.id }),
    ).rejects.toBeInstanceOf(VehicleNotFoundError);
  });
});
