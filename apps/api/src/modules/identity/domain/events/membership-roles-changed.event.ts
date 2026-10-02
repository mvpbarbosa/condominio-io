import type { DomainEvent } from '../../../../shared/domain/domain-event';

// Trocar o papel de um membro muda o que ele pode fazer no condomínio, então a auditoria guarda o
// antes e o depois (RN-069).
export class MembershipRolesChanged implements DomainEvent {
  readonly name = 'identity.membership.roles-changed';

  constructor(
    readonly membershipId: string,
    readonly condominiumId: string,
    readonly userId: string,
    readonly before: string[],
    readonly after: string[],
    readonly occurredAt: Date,
  ) {}
}
