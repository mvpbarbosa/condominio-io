import type { DomainEvent } from '../../../../shared/domain/domain-event';

// Payload mínimo: ids e quando aconteceu. Nada de token nem dado pessoal (docs/06).
export class InvitationSent implements DomainEvent {
  readonly name = 'identity.invitation.sent';

  constructor(
    readonly invitationId: string,
    readonly condominiumId: string,
    readonly personId: string,
    readonly occurredAt: Date,
  ) {}
}
