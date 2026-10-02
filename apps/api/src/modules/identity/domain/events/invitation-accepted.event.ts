import type { DomainEvent } from '../../../../shared/domain/domain-event';

export class InvitationAccepted implements DomainEvent {
  readonly name = 'identity.invitation.accepted';

  constructor(
    readonly invitationId: string,
    readonly condominiumId: string,
    readonly personId: string,
    readonly occurredAt: Date,
  ) {}
}
