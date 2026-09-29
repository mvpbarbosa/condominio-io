import { DomainError } from '../../../shared/domain/domain-error';

export class SpaceNotFoundError extends DomainError {
  readonly code = 'SPACE_NOT_FOUND';

  constructor() {
    super('Space not found in this condominium');
  }
}

export class SpaceNameTakenError extends DomainError {
  readonly code = 'SPACE_NAME_TAKEN';

  constructor() {
    super('Space name already used in this condominium');
  }
}

export class SpaceInactiveError extends DomainError {
  readonly code = 'SPACE_INACTIVE';

  constructor() {
    super('Space is inactive');
  }
}

// Bloquear por cima de reserva ativa deixaria a reserva de pé num horário fechado. O bloqueio
// espera as reservas serem canceladas primeiro.
export class SpaceBlockConflictError extends DomainError {
  readonly code = 'SPACE_BLOCK_CONFLICT';

  constructor() {
    super('Active reservations overlap the block period');
  }
}
