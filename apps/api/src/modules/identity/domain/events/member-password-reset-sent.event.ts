import type { DomainEvent } from '../../../../shared/domain/domain-event';

export class MemberPasswordResetSent implements DomainEvent {
  readonly name = 'identity.membership.password-reset-sent';

  constructor(
    readonly membershipId: string,
    readonly condominiumId: string,
    readonly userId: string,
    readonly occurredAt: Date,
  ) {}
}
