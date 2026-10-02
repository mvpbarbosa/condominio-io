import type { DomainEvent } from '../../../../shared/domain/domain-event';

export class CommunicationPublished implements DomainEvent {
  readonly name = 'communication.published';

  constructor(
    readonly communicationId: string,
    readonly condominiumId: string,
    readonly occurredAt: Date,
  ) {}
}
