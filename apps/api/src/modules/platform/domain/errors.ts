import { DomainError } from '../../../shared/domain/domain-error';

export class TenantNotFoundError extends DomainError {
  readonly code = 'TENANT_NOT_FOUND';

  constructor() {
    super('Tenant not found');
  }
}

// Tenant com usuário de plataforma não é cliente: suspender ou cancelar trancaria a própria
// administração da plataforma para fora (RN-071).
export class PlatformTenantImmutableError extends DomainError {
  readonly code = 'PLATFORM_TENANT_IMMUTABLE';

  constructor() {
    super('The platform tenant cannot be changed');
  }
}

export class TenantInvalidTransitionError extends DomainError {
  readonly code = 'TENANT_INVALID_TRANSITION';

  constructor(from: string, to: string) {
    super(`Tenant cannot go from ${from} to ${to}`);
  }
}

export class TenantCancelledError extends DomainError {
  readonly code = 'TENANT_CANCELLED';

  constructor() {
    super('Tenant is cancelled');
  }
}

export class PlanNameTakenError extends DomainError {
  readonly code = 'PLAN_NAME_TAKEN';

  constructor() {
    super('Plan name already used');
  }
}

// Plano citado no corpo da requisição que não existe.
export class PlanNotFoundError extends DomainError {
  readonly code = 'PLAN_NOT_FOUND';

  constructor(override readonly field: string) {
    super('Plan not found');
  }
}

export class SubscriptionNotFoundError extends DomainError {
  readonly code = 'SUBSCRIPTION_NOT_FOUND';

  constructor() {
    super('Subscription not found');
  }
}

export class SubscriptionAlreadyOpenError extends DomainError {
  readonly code = 'SUBSCRIPTION_ALREADY_OPEN';

  constructor() {
    super('Tenant already has an open subscription');
  }
}

export class SubscriptionInvalidTransitionError extends DomainError {
  readonly code = 'SUBSCRIPTION_INVALID_TRANSITION';

  constructor(from: string, to: string) {
    super(`Subscription cannot go from ${from} to ${to}`);
  }
}
