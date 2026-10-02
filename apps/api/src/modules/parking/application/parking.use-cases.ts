import { Inject, Injectable } from '@nestjs/common';
import type { Page, PageRequest } from '../../../core/pagination/page';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../shared/application/domain-event-publisher';
import { CLOCK, type Clock } from '../../identity/application/ports/clock';
import { ParkingSpace, Vehicle } from '../domain/entities';
import {
  ParkingSpaceIdentifierTakenError,
  ParkingSpaceNotFoundError,
  UnitNotFoundError,
  VehicleAlreadyRegisteredError,
  VehicleNotFoundError,
  VehicleUnitNotAllowedError,
} from '../domain/errors';
import {
  PARKING_SPACE_REPOSITORY,
  type ParkingSpaceRepository,
  type ParkingSpaceView,
  UNIT_ACCESS,
  type UnitAccess,
  VEHICLE_REPOSITORY,
  type VehicleRepository,
} from './ports';

export interface UnitVehiclesCommand {
  condominiumId: string;
  unitId: string;
  userId: string;
  // Quem gere moradores (resident.update) gere os veículos de qualquer unidade.
  canManageVehicles: boolean;
}

async function assertUnitInCondominium(
  units: UnitAccess,
  unitId: string,
  condominiumId: string,
): Promise<void> {
  if (!(await units.unitExistsInCondominium(unitId, condominiumId))) {
    throw new UnitNotFoundError();
  }
}

// RN-027 e RN-022: morador cuida e vê só os veículos das unidades com vínculo aberto.
async function assertVehicleAccess(units: UnitAccess, command: UnitVehiclesCommand): Promise<void> {
  await assertUnitInCondominium(units, command.unitId, command.condominiumId);
  if (command.canManageVehicles) return;
  const linked = await units.unitIdsForUser(command.userId, command.condominiumId);
  if (!linked.includes(command.unitId)) {
    throw new VehicleUnitNotAllowedError();
  }
}

@Injectable()
export class CreateParkingSpaceUseCase {
  constructor(
    @Inject(PARKING_SPACE_REPOSITORY) private readonly spaces: ParkingSpaceRepository,
    @Inject(UNIT_ACCESS) private readonly units: UnitAccess,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: {
    condominiumId: string;
    identifier: string;
    unitId?: string;
  }): Promise<ParkingSpace> {
    if (command.unitId) {
      await assertUnitInCondominium(this.units, command.unitId, command.condominiumId);
    }
    const space = ParkingSpace.create({ ...command, now: this.clock.now() });
    if (await this.spaces.existsWithIdentifier(command.condominiumId, space.identifier)) {
      throw new ParkingSpaceIdentifierTakenError();
    }
    await this.spaces.save(space);
    await this.events.publishAll(space.pullDomainEvents());
    return space;
  }
}

@Injectable()
export class AssignParkingSpaceUseCase {
  constructor(
    @Inject(PARKING_SPACE_REPOSITORY) private readonly spaces: ParkingSpaceRepository,
    @Inject(UNIT_ACCESS) private readonly units: UnitAccess,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: {
    condominiumId: string;
    parkingSpaceId: string;
    unitId: string | null;
  }): Promise<ParkingSpace> {
    // Busca escopada pelo condomínio do contexto: vaga de outro condomínio responde 404.
    const space = await this.spaces.findById(command.parkingSpaceId, command.condominiumId);
    if (!space) {
      throw new ParkingSpaceNotFoundError();
    }
    if (command.unitId) {
      await assertUnitInCondominium(this.units, command.unitId, command.condominiumId);
    }
    space.assign(command.unitId ?? undefined, this.clock.now());
    await this.spaces.save(space);
    await this.events.publishAll(space.pullDomainEvents());
    return space;
  }
}

@Injectable()
export class ListParkingSpacesUseCase {
  constructor(@Inject(PARKING_SPACE_REPOSITORY) private readonly spaces: ParkingSpaceRepository) {}

  execute(
    filter: { condominiumId: string; unitId?: string },
    page: PageRequest,
  ): Promise<Page<ParkingSpaceView>> {
    return this.spaces.findPage(filter, page);
  }
}

@Injectable()
export class RegisterVehicleUseCase {
  constructor(
    @Inject(VEHICLE_REPOSITORY) private readonly vehicles: VehicleRepository,
    @Inject(UNIT_ACCESS) private readonly units: UnitAccess,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(
    command: UnitVehiclesCommand & { plate: string; model?: string; color?: string },
  ): Promise<Vehicle> {
    await assertVehicleAccess(this.units, command);
    const vehicle = Vehicle.register({
      unitId: command.unitId,
      plate: command.plate,
      model: command.model,
      color: command.color,
      now: this.clock.now(),
    });
    if (await this.vehicles.existsWithPlate(command.unitId, vehicle.plate.value)) {
      throw new VehicleAlreadyRegisteredError();
    }
    await this.vehicles.save(vehicle);
    await this.events.publishAll(vehicle.pullDomainEvents());
    return vehicle;
  }
}

@Injectable()
export class ListUnitVehiclesUseCase {
  constructor(
    @Inject(VEHICLE_REPOSITORY) private readonly vehicles: VehicleRepository,
    @Inject(UNIT_ACCESS) private readonly units: UnitAccess,
  ) {}

  async execute(command: UnitVehiclesCommand): Promise<Vehicle[]> {
    await assertVehicleAccess(this.units, command);
    return this.vehicles.findByUnit(command.unitId);
  }
}

@Injectable()
export class RemoveVehicleUseCase {
  constructor(
    @Inject(VEHICLE_REPOSITORY) private readonly vehicles: VehicleRepository,
    @Inject(UNIT_ACCESS) private readonly units: UnitAccess,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: UnitVehiclesCommand & { vehicleId: string }): Promise<void> {
    await assertVehicleAccess(this.units, command);
    const vehicle = await this.vehicles.findById(command.vehicleId, command.unitId);
    if (!vehicle) {
      throw new VehicleNotFoundError();
    }
    vehicle.remove(this.clock.now());
    await this.vehicles.delete(vehicle);
    await this.events.publishAll(vehicle.pullDomainEvents());
  }
}
