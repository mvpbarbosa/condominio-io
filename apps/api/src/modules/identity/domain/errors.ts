import { DomainError } from '../../../shared/domain/domain-error';

export class UserBlockedError extends DomainError {
  readonly code = 'USER_BLOCKED';

  constructor() {
    super('User is blocked');
  }
}

export class UserNotActiveError extends DomainError {
  readonly code = 'USER_NOT_ACTIVE';

  constructor() {
    super('User is not active');
  }
}
