import type { DomainEvent } from './domain-event';
import { Entity } from './entity';

// Eventos ficam acumulados no aggregate e são publicados depois do commit (docs/01 seção 6).
export abstract class AggregateRoot<Id extends string = string> extends Entity<Id> {
  private events: DomainEvent[] = [];

  protected record(event: DomainEvent): void {
    this.events.push(event);
  }

  pullDomainEvents(): DomainEvent[] {
    const pending = this.events;
    this.events = [];
    return pending;
  }

  get hasPendingEvents(): boolean {
    return this.events.length > 0;
  }
}
