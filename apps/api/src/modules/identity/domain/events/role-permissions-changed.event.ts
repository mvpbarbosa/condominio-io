import type { DomainEvent } from '../../../../shared/domain/domain-event';

// PermissionChanged de docs/01: mudar permissão muda o acesso de todo mundo com o papel, então a
// auditoria guarda o antes e o depois.
export class RolePermissionsChanged implements DomainEvent {
  readonly name = 'identity.role.permissions-changed';

  constructor(
    readonly roleId: string,
    readonly condominiumId: string | undefined,
    readonly before: string[],
    readonly after: string[],
    readonly occurredAt: Date,
  ) {}
}
