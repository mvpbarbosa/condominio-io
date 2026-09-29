import { DomainError } from '../../../shared/domain/domain-error';

export enum ReservationRule {
  Capacity = 'capacity',
  Advance = 'advance',
  Duration = 'duration',
  Limit = 'limit',
  Cancellation = 'cancellation',
  Debt = 'debt',
  Schedule = 'schedule',
}

// Um code só para toda regra configurável (docs/04), com a regra e o campo em details para o
// cliente saber o que ajustar.
export class ReservationPolicyViolationError extends DomainError {
  readonly code = 'RESERVATION_POLICY_VIOLATION';

  constructor(
    readonly rule: ReservationRule,
    override readonly field: string,
  ) {
    super(`Reservation violates the ${rule} policy`);
  }
}

// Vem da checagem de aplicação ou da constraint de exclusão do Postgres, que é a fonte final.
export class ReservationConflictError extends DomainError {
  readonly code = 'RESERVATION_CONFLICT';

  constructor() {
    super('Another active reservation overlaps this period');
  }
}

export class ReservationNotFoundError extends DomainError {
  readonly code = 'RESERVATION_NOT_FOUND';

  constructor() {
    super('Reservation not found in this condominium');
  }
}

export class ReservationInvalidTransitionError extends DomainError {
  readonly code = 'RESERVATION_INVALID_TRANSITION';

  constructor(from: string, action: string) {
    super(`Cannot ${action} a reservation in status ${from}`);
  }
}

export class ReservationExpiredError extends DomainError {
  readonly code = 'RESERVATION_EXPIRED';

  constructor() {
    super('Pending reservation has expired');
  }
}

// RN-037: a reserva pertence à unidade, então quem pede precisa ter vínculo com ela.
export class ReservationUnitNotAllowedError extends DomainError {
  readonly code = 'RESERVATION_UNIT_NOT_ALLOWED';

  constructor() {
    super('Requester has no active link with this unit');
  }
}

// Mesmos codes do módulo de espaços e de condomínio: para o cliente o erro é o mesmo, venha de
// onde vier.
export class ReservableSpaceNotFoundError extends DomainError {
  readonly code = 'SPACE_NOT_FOUND';

  constructor() {
    super('Space not found in this condominium');
  }
}

export class ReservableSpaceInactiveError extends DomainError {
  readonly code = 'SPACE_INACTIVE';

  constructor() {
    super('Space is inactive');
  }
}

export class ReservationUnitNotFoundError extends DomainError {
  readonly code = 'UNIT_NOT_FOUND';

  constructor() {
    super('Unit not found in this condominium');
  }
}

// Cancelar é do solicitante ou de quem administra reservas (docs/04).
export class ReservationNotOwnedError extends DomainError {
  readonly code = 'RESERVATION_NOT_OWNED';

  constructor() {
    super('Only the requester or an administrator can do this');
  }
}
