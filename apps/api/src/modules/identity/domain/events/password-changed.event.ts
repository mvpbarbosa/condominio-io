import type { DomainEvent } from '../../../../shared/domain/domain-event';

export class PasswordChanged implements DomainEvent {
  readonly name = 'identity.user.password-changed';

  constructor(
    readonly userId: string,
    readonly tenantId: string,
    readonly occurredAt: Date,
  ) {}
}
