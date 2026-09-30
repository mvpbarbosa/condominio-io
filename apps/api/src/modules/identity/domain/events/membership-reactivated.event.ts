import type { DomainEvent } from '../../../../shared/domain/domain-event';

export class MembershipReactivated implements DomainEvent {
  readonly name = 'identity.membership.reactivated';

  constructor(
    readonly membershipId: string,
    readonly condominiumId: string,
    readonly userId: string,
    readonly occurredAt: Date,
  ) {}
}
