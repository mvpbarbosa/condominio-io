import type { DomainEvent } from '../../../../shared/domain/domain-event';

export class RequestReviewed implements DomainEvent {
  readonly name = 'people.request.reviewed';

  constructor(
    readonly requestId: string,
    readonly condominiumId: string,
    readonly reviewedByUserId: string,
    readonly status: string,
    readonly occurredAt: Date,
  ) {}
}
