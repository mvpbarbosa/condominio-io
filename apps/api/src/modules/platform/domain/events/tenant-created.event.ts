import type { DomainEvent } from '../../../../shared/domain/domain-event';

export class TenantCreated implements DomainEvent {
  readonly name = 'platform.tenant.created';

  constructor(
    readonly tenantId: string,
    readonly tenantName: string,
    readonly occurredAt: Date,
  ) {}
}
