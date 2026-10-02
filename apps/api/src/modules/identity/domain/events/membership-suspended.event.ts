import type { DomainEvent } from '../../../../shared/domain/domain-event';

export class MembershipSuspended implements DomainEvent {
  readonly name = 'identity.membership.suspended';

  constructor(
    readonly membershipId: string,
    readonly condominiumId: string,
    readonly userId: string,
    readonly occurredAt: Date,
  ) {}
}
