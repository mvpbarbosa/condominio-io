import type { DomainEvent } from '../../../../shared/domain/domain-event';

export class PersonUnitLinked implements DomainEvent {
  readonly name = 'people.person-unit.linked';

  constructor(
    readonly personUnitId: string,
    readonly personId: string,
    readonly unitId: string,
    readonly relationType: string,
    readonly occurredAt: Date,
  ) {}
}
