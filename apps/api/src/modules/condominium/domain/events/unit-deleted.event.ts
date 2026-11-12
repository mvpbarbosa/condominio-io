import type { DomainEvent } from '../../../../shared/domain/domain-event';

export class UnitDeleted implements DomainEvent {
  readonly name = 'condominium.unit.deleted';

  constructor(
    readonly unitId: string,
    readonly condominiumId: string,
    readonly identifier: string,
    readonly blockId: string | undefined,
    readonly occurredAt: Date,
  ) {}
}
