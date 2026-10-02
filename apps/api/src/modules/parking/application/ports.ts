import type { Page, PageRequest } from '../../../core/pagination/page';
import type { ParkingSpace, Vehicle } from '../domain/entities';

export const PARKING_SPACE_REPOSITORY = Symbol('ParkingSpaceRepository');
export const VEHICLE_REPOSITORY = Symbol('VehicleRepository');
export const UNIT_ACCESS = Symbol('ParkingUnitAccess');

export interface ParkingSpaceView {
  id: string;
  identifier: string;
  unitId?: string;
  unitIdentifier?: string;
  createdAt: Date;
}

export interface ParkingSpaceRepository {
  findById(id: string, condominiumId: string): Promise<ParkingSpace | null>;
  existsWithIdentifier(condominiumId: string, identifier: string): Promise<boolean>;
  findPage(
    filter: { condominiumId: string; unitId?: string },
    page: PageRequest,
  ): Promise<Page<ParkingSpaceView>>;
  // Corrida no identificador único vira ParkingSpaceIdentifierTakenError.
  save(space: ParkingSpace): Promise<void>;
}

export interface VehicleRepository {
  findById(id: string, unitId: string): Promise<Vehicle | null>;
  findByUnit(unitId: string): Promise<Vehicle[]>;
  existsWithPlate(unitId: string, plate: string): Promise<boolean>;
  // Corrida na placa única por unidade vira VehicleAlreadyRegisteredError.
  save(vehicle: Vehicle): Promise<void>;
  delete(vehicle: Vehicle): Promise<void>;
}

export interface UnitAccess {
  unitExistsInCondominium(unitId: string, condominiumId: string): Promise<boolean>;
  // Unidades com vínculo aberto do usuário no condomínio (RN-027).
  unitIdsForUser(userId: string, condominiumId: string): Promise<string[]>;
}
