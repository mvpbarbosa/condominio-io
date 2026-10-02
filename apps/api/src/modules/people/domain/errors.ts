import { DomainError } from '../../../shared/domain/domain-error';

// RN-008: ocupar duas unidades ao mesmo tempo não existe. Proprietário pode ter várias unidades,
// porque posse não é ocupação.
export class PersonUnitConflictError extends DomainError {
  readonly code = 'PERSON_UNIT_CONFLICT';

  constructor() {
    super('Person already occupies another unit');
  }
}

export class PersonUnitDuplicatedError extends DomainError {
  readonly code = 'PERSON_UNIT_DUPLICATED';

  constructor() {
    super('Person already has this relation with the unit');
  }
}

export class PersonUnitNotFoundError extends DomainError {
  readonly code = 'PERSON_UNIT_NOT_FOUND';

  constructor() {
    super('Active link not found for this person and unit');
  }
}

export class PersonUnitAlreadyEndedError extends DomainError {
  readonly code = 'PERSON_UNIT_ALREADY_ENDED';

  constructor() {
    super('Link already ended');
  }
}

export class ResidentNotFoundError extends DomainError {
  readonly code = 'RESIDENT_NOT_FOUND';

  constructor() {
    super('Resident not found in this condominium');
  }
}

export class UnitNotFoundError extends DomainError {
  readonly code = 'UNIT_NOT_FOUND';

  constructor() {
    super('Unit not found in this condominium');
  }
}

export class RequestNotFoundError extends DomainError {
  readonly code = 'REQUEST_NOT_FOUND';

  constructor() {
    super('Request not found in this condominium');
  }
}

export class RequestAlreadyReviewedError extends DomainError {
  readonly code = 'REQUEST_ALREADY_REVIEWED';

  constructor() {
    super('Request was already reviewed');
  }
}
