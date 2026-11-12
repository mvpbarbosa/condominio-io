import { DomainError } from '../../../shared/domain/domain-error';

export class CondominiumNotFoundError extends DomainError {
  readonly code = 'CONDOMINIUM_NOT_FOUND';

  constructor() {
    super('Condominium not found');
  }
}

export class CondominiumDocumentTakenError extends DomainError {
  readonly code = 'CONDOMINIUM_DOCUMENT_TAKEN';

  constructor() {
    super('Document already used in this tenant');
  }
}

export class TenantNotActiveError extends DomainError {
  readonly code = 'TENANT_NOT_ACTIVE';

  constructor() {
    super('Tenant is not active');
  }
}

export class BlockNameTakenError extends DomainError {
  readonly code = 'BLOCK_NAME_TAKEN';

  constructor() {
    super('Block name already used in this condominium');
  }
}

export class BlockNotFoundError extends DomainError {
  readonly code = 'BLOCK_NOT_FOUND';

  constructor() {
    super('Block not found in this condominium');
  }
}

export class UnitBlockRequiredError extends DomainError {
  readonly code = 'UNIT_BLOCK_REQUIRED';

  constructor() {
    super('This condominium has blocks: the unit must belong to one');
  }
}

export class UnitNotFoundError extends DomainError {
  readonly code = 'UNIT_NOT_FOUND';

  constructor() {
    super('Unit not found in this condominium');
  }
}

export class UnitInUseError extends DomainError {
  readonly code = 'UNIT_IN_USE';
  override readonly field = 'unitIds';

  constructor() {
    super('Unit has residents, reservations, vehicles, parking or communications and stays');
  }
}

export class UnitIdentifierTakenError extends DomainError {
  readonly code = 'UNIT_IDENTIFIER_TAKEN';

  constructor() {
    super('Unit identifier already used in this block');
  }
}
