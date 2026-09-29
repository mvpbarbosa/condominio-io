import type { DomainEvent } from '../domain/domain-event';

export const DOMAIN_EVENT_PUBLISHER = Symbol('DomainEventPublisher');

// Publicação acontece depois do commit: um rollback não pode ter emitido evento (docs/01 seção 6).
export interface DomainEventPublisher {
  publishAll(events: DomainEvent[]): Promise<void>;
}
