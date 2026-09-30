import type { DomainEvent } from '../../../../shared/domain/domain-event';

export interface SubscriptionSnapshot {
  planId: string;
  status: string;
  currentPeriodEnd: string;
}

export class SubscriptionChanged implements DomainEvent {
  constructor(
    readonly name: 'platform.subscription.started' | 'platform.subscription.updated',
    readonly subscriptionId: string,
    readonly tenantId: string,
    readonly before: SubscriptionSnapshot | undefined,
    readonly after: SubscriptionSnapshot,
    readonly occurredAt: Date,
  ) {}
}
