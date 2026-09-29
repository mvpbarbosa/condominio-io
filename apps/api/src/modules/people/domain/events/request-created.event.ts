import type { DomainEvent } from '../../../../shared/domain/domain-event';

export class RequestCreated implements DomainEvent {
  readonly name = 'people.request.created';

  constructor(
    readonly requestId: string,
    readonly condominiumId: string,
    readonly requestedByUserId: string,
    readonly occurredAt: Date,
  ) {}
}
