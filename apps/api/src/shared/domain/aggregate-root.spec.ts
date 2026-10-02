import { describe, expect, it } from 'vitest';
import { AggregateRoot } from './aggregate-root';
import type { DomainEvent } from './domain-event';

class SampleEvent implements DomainEvent {
  readonly name = 'sample.happened';
  readonly occurredAt = new Date('2026-09-25T12:00:00Z');
}

class Sample extends AggregateRoot {
  constructor(id: string) {
    super(id);
  }

  doSomething(): void {
    this.record(new SampleEvent());
  }
}

describe('AggregateRoot', () => {
  it('acumula eventos registrados', () => {
    const sample = new Sample('id-1');
    sample.doSomething();

    expect(sample.hasPendingEvents).toBe(true);
  });

  it('entrega e limpa os eventos pendentes', () => {
    const sample = new Sample('id-1');
    sample.doSomething();

    expect(sample.pullDomainEvents()).toEqual([
      expect.objectContaining({ name: 'sample.happened' }),
    ]);
    expect(sample.pullDomainEvents()).toEqual([]);
    expect(sample.hasPendingEvents).toBe(false);
  });

  it('compara por identidade', () => {
    expect(new Sample('id-1').equals(new Sample('id-1'))).toBe(true);
    expect(new Sample('id-1').equals(new Sample('id-2'))).toBe(false);
    expect(new Sample('id-1').equals(undefined)).toBe(false);
  });
});
