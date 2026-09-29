import { EventEmitter2 } from '@nestjs/event-emitter';
import { describe, expect, it, vi } from 'vitest';
import type { DomainEvent } from '../../shared/domain/domain-event';
import { EventEmitterDomainEventPublisher } from './event-emitter-domain-event-publisher';

const event: DomainEvent = {
  name: 'identity.invitation.sent',
  occurredAt: new Date('2026-09-29T12:00:00Z'),
};

describe('EventEmitterDomainEventPublisher', () => {
  it('entrega cada evento ao barramento', async () => {
    const emitter = new EventEmitter2();
    const received: DomainEvent[] = [];
    emitter.on('identity.invitation.sent', (payload: DomainEvent) => received.push(payload));

    await new EventEmitterDomainEventPublisher(emitter).publishAll([event]);

    expect(received).toEqual([event]);
  });

  it('não propaga falha de consumidor, porque o fato já foi commitado', async () => {
    const emitter = new EventEmitter2();
    emitter.on('identity.invitation.sent', () => {
      throw new Error('consumer falhou');
    });
    const publisher = new EventEmitterDomainEventPublisher(emitter);
    const logger = vi.spyOn(
      Object.getPrototypeOf(Reflect.get(publisher, 'logger')) as { error: () => void },
      'error',
    );
    logger.mockImplementation(() => undefined);

    await expect(publisher.publishAll([event])).resolves.toBeUndefined();
    expect(logger).toHaveBeenCalledOnce();

    logger.mockRestore();
  });
});
