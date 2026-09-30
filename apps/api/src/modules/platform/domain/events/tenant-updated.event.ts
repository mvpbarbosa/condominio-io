import type { DomainEvent } from '../../../../shared/domain/domain-event';

export interface TenantSnapshot {
  name: string;
  status: string;
}

export class TenantUpdated implements DomainEvent {
  readonly name = 'platform.tenant.updated';

  constructor(
    readonly tenantId: string,
    readonly before: TenantSnapshot,
    readonly after: TenantSnapshot,
    readonly occurredAt: Date,
  ) {}
}
