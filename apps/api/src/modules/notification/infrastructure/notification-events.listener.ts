import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { CommunicationPublished } from '../../communication/domain/events/communication-published.event';
import type { RequestCreated } from '../../people/domain/events/request-created.event';
import type { RequestReviewed } from '../../people/domain/events/request-reviewed.event';
import type { ReservationCreated } from '../../reservation/domain/events/reservation-created.event';
import { NOTIFICATION_DISPATCHER, type NotificationDispatcher } from '../application/ports';
import { NotificationType } from '../domain/notification';

interface ReservationEvent {
  reservationId: string;
  condominiumId: string;
}

// Traduz eventos de domínio em fontes de notificação (RN-056, RN-057). Só lê ids do evento; quem
// recebe é resolvido depois, pelo worker.
@Injectable()
export class NotificationEventsListener {
  constructor(
    @Inject(NOTIFICATION_DISPATCHER) private readonly dispatcher: NotificationDispatcher,
  ) {}

  @OnEvent('communication.published')
  onCommunicationPublished(event: CommunicationPublished): void {
    this.dispatcher.dispatch({
      type: NotificationType.CommunicationPublished,
      resourceId: event.communicationId,
      condominiumId: event.condominiumId,
    });
  }

  // Reserva que já nasce confirmada não pede ação de ninguém; pendente avisa quem aprova.
  @OnEvent('reservation.created')
  onReservationCreated(event: ReservationCreated): void {
    if (event.status !== 'PENDING') return;
    this.dispatcher.dispatch({
      type: NotificationType.ReservationPending,
      resourceId: event.reservationId,
      condominiumId: event.condominiumId,
    });
  }

  @OnEvent('reservation.approved')
  onReservationApproved(event: ReservationEvent): void {
    this.dispatchToRequester(NotificationType.ReservationApproved, event);
  }

  @OnEvent('reservation.rejected')
  onReservationRejected(event: ReservationEvent): void {
    this.dispatchToRequester(NotificationType.ReservationRejected, event);
  }

  @OnEvent('reservation.cancelled')
  onReservationCancelled(event: ReservationEvent): void {
    this.dispatchToRequester(NotificationType.ReservationCancelled, event);
  }

  @OnEvent('reservation.expired')
  onReservationExpired(event: ReservationEvent): void {
    this.dispatchToRequester(NotificationType.ReservationExpired, event);
  }

  @OnEvent('people.request.created')
  onRequestCreated(event: RequestCreated): void {
    this.dispatcher.dispatch({
      type: NotificationType.RequestCreated,
      resourceId: event.requestId,
      condominiumId: event.condominiumId,
    });
  }

  @OnEvent('people.request.reviewed')
  onRequestReviewed(event: RequestReviewed): void {
    this.dispatcher.dispatch({
      type: NotificationType.RequestReviewed,
      resourceId: event.requestId,
      condominiumId: event.condominiumId,
    });
  }

  private dispatchToRequester(type: NotificationType, event: ReservationEvent): void {
    this.dispatcher.dispatch({
      type,
      resourceId: event.reservationId,
      condominiumId: event.condominiumId,
    });
  }
}
