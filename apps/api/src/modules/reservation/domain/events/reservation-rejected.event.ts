import type { DomainEvent } from '../../../../shared/domain/domain-event';

export class ReservationRejected implements DomainEvent {
  readonly name = 'reservation.rejected';

  constructor(
    readonly reservationId: string,
    readonly condominiumId: string,
    readonly spaceId: string,
    readonly unitId: string,
    readonly status: string,
    readonly occurredAt: Date,
  ) {}
}
