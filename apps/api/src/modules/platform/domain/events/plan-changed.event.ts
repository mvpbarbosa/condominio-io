import type { DomainEvent } from '../../../../shared/domain/domain-event';

export interface PlanSnapshot {
  name: string;
  price: string;
  limits: Record<string, unknown>;
}

// Criação e edição de plano mudam o catálogo comercial, então a auditoria guarda os dois lados.
export class PlanChanged implements DomainEvent {
  constructor(
    readonly name: 'platform.plan.created' | 'platform.plan.updated',
    readonly planId: string,
    readonly before: PlanSnapshot | undefined,
    readonly after: PlanSnapshot,
    readonly occurredAt: Date,
  ) {}
}
