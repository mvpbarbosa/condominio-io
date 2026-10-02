import type { DomainEvent } from '../../../../shared/domain/domain-event';

export class PersonUnitUnlinked implements DomainEvent {
  readonly name = 'people.person-unit.unlinked';

  constructor(
    readonly personUnitId: string,
    readonly personId: string,
    readonly unitId: string,
    readonly occurredAt: Date,
  ) {}
}
