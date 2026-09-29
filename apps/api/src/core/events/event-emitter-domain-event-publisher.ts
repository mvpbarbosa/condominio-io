import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { DomainEventPublisher } from '../../shared/application/domain-event-publisher';
import type { DomainEvent } from '../../shared/domain/domain-event';

// Barramento in-process do NestJS. Falha de consumidor não desfaz o fato já commitado, então é
// registrada e não propagada (ADR-0010).
@Injectable()
export class EventEmitterDomainEventPublisher implements DomainEventPublisher {
  private readonly logger = new Logger(EventEmitterDomainEventPublisher.name);

  constructor(private readonly emitter: EventEmitter2) {}

  async publishAll(events: DomainEvent[]): Promise<void> {
    for (const event of events) {
      try {
        await this.emitter.emitAsync(event.name, event);
      } catch (error) {
        this.logger.error({ err: error, event: event.name }, 'Domain event consumer failed');
      }
    }
  }
}
