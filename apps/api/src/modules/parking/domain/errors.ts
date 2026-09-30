import { DomainError } from '../../../shared/domain/domain-error';

export class ParkingSpaceIdentifierTakenError extends DomainError {
  readonly code = 'PARKING_SPACE_IDENTIFIER_TAKEN';

  constructor() {
    super('Parking space identifier already used in this condominium');
  }
}

export class ParkingSpaceNotFoundError extends DomainError {
  readonly code = 'PARKING_SPACE_NOT_FOUND';

  constructor() {
    super('Parking space not found');
  }
}

export class UnitNotFoundError extends DomainError {
  readonly code = 'UNIT_NOT_FOUND';

  constructor() {
    super('Unit not found in this condominium');
  }
}

export class VehicleAlreadyRegisteredError extends DomainError {
  readonly code = 'VEHICLE_ALREADY_REGISTERED';

  constructor() {
    super('Vehicle already registered for this unit');
  }
}

export class VehicleNotFoundError extends DomainError {
  readonly code = 'VEHICLE_NOT_FOUND';

  constructor() {
    super('Vehicle not found');
  }
}

// RN-027: morador cadastra veículo para unidade com vínculo válido.
export class VehicleUnitNotAllowedError extends DomainError {
  readonly code = 'VEHICLE_UNIT_NOT_ALLOWED';

  constructor() {
    super('User has no open link to this unit');
  }
}
