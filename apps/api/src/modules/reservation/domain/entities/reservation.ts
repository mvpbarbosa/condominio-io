import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';
import type { DomainEvent } from '../../../../shared/domain/domain-event';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import type { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { LicensePlate } from '../../../../shared/domain/value-objects/license-plate';
import { Phone } from '../../../../shared/domain/value-objects/phone';
import { ReservationExpiredError, ReservationInvalidTransitionError } from '../errors';
import { ReservationApproved } from '../events/reservation-approved.event';
import { ReservationCancelled } from '../events/reservation-cancelled.event';
import { ReservationCreated } from '../events/reservation-created.event';
import { ReservationExpired } from '../events/reservation-expired.event';
import { ReservationRejected } from '../events/reservation-rejected.event';
import { ACTIVE_STATUSES, ReservationStatus } from './reservation-status';

const MAX_GUESTS = 500;
const MAX_VEHICLES = 50;

export interface ReservationGuest {
  id: string;
  name: string;
  phone?: string;
}

export interface VisitorVehicle {
  id: string;
  plate: LicensePlate;
  model?: string;
}

export interface ReservationProps {
  condominiumId: string;
  spaceId: string;
  unitId: string;
  requestedByUserId: string;
  status: ReservationStatus;
  period: DateRange;
  expiresAt?: Date;
  guests: ReservationGuest[];
  visitorVehicles: VisitorVehicle[];
  createdAt: Date;
}

export interface RequestReservationInput {
  id?: string;
  condominiumId: string;
  spaceId: string;
  unitId: string;
  requestedByUserId: string;
  period: DateRange;
  initialStatus: ReservationStatus;
  pendingExpiresAt?: Date;
  guests?: { name: string; phone?: string }[];
  visitorVehicles?: { plate: string; model?: string }[];
  now: Date;
}

function toGuests(input: { name: string; phone?: string }[]): ReservationGuest[] {
  if (input.length > MAX_GUESTS) {
    throw new InvalidValueError('guests', 'quantidade acima do permitido');
  }
  // RN-051: convidado tem nome e, opcionalmente, telefone.
  return input.map((guest) => {
    const name = guest.name.trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 120) {
      throw new InvalidValueError('guests.name', 'tamanho fora do permitido');
    }
    return {
      id: randomUUID(),
      name,
      phone: guest.phone ? Phone.create(guest.phone).value : undefined,
    };
  });
}

function toVehicles(input: { plate: string; model?: string }[]): VisitorVehicle[] {
  if (input.length > MAX_VEHICLES) {
    throw new InvalidValueError('visitorVehicles', 'quantidade acima do permitido');
  }
  const vehicles = input.map((vehicle) => {
    const model = vehicle.model?.trim();
    if (model !== undefined && (model.length === 0 || model.length > 60)) {
      throw new InvalidValueError('visitorVehicles.model', 'tamanho fora do permitido');
    }
    return { id: randomUUID(), plate: LicensePlate.create(vehicle.plate), model };
  });
  const plates = new Set(vehicles.map((vehicle) => vehicle.plate.value));
  if (plates.size !== vehicles.length) {
    throw new InvalidValueError('visitorVehicles.plate', 'placa repetida na mesma reserva');
  }
  return vehicles;
}

// Reserva pertence à unidade e registra quem pediu (RN-037). Convidados e veículos visitantes só
// existem dentro dela (docs/01, tabela de aggregates).
export class Reservation extends AggregateRoot {
  private constructor(
    id: string,
    private props: ReservationProps,
  ) {
    super(id);
  }

  static request(input: RequestReservationInput): Reservation {
    const pending = input.initialStatus === ReservationStatus.Pending;
    // Pendente segura o horário por tempo limitado (RN-041, RN-042) e nunca além do início.
    const expiresAt =
      pending && input.pendingExpiresAt
        ? new Date(Math.min(input.pendingExpiresAt.getTime(), input.period.startAt.getTime()))
        : undefined;

    const reservation = new Reservation(input.id ?? randomUUID(), {
      condominiumId: input.condominiumId,
      spaceId: input.spaceId,
      unitId: input.unitId,
      requestedByUserId: input.requestedByUserId,
      status: input.initialStatus,
      period: input.period,
      expiresAt,
      guests: toGuests(input.guests ?? []),
      visitorVehicles: toVehicles(input.visitorVehicles ?? []),
      createdAt: input.now,
    });
    reservation.record(
      new ReservationCreated(
        reservation.id,
        input.condominiumId,
        input.spaceId,
        input.unitId,
        input.initialStatus,
        input.now,
      ),
    );
    return reservation;
  }

  static restore(id: string, props: ReservationProps): Reservation {
    return new Reservation(id, props);
  }

  approve(now: Date): void {
    this.assertStatus([ReservationStatus.Pending], 'approve');
    if (this.isPendingExpired(now)) {
      throw new ReservationExpiredError();
    }
    this.transition(ReservationStatus.Confirmed, now, ReservationApproved);
  }

  reject(now: Date): void {
    this.assertStatus([ReservationStatus.Pending], 'reject');
    this.transition(ReservationStatus.Rejected, now, ReservationRejected);
  }

  cancel(now: Date): void {
    this.assertStatus(ACTIVE_STATUSES, 'cancel');
    if (this.props.period.endAt <= now) {
      throw new ReservationInvalidTransitionError(this.props.status, 'cancel');
    }
    this.transition(ReservationStatus.Cancelled, now, ReservationCancelled);
  }

  // Idempotente: o job pode rodar duas vezes sobre a mesma reserva sem duplicar evento (docs/05).
  expire(now: Date): boolean {
    if (!this.isPendingExpired(now)) return false;
    this.transition(ReservationStatus.Expired, now, ReservationExpired);
    return true;
  }

  complete(now: Date): boolean {
    if (this.props.status !== ReservationStatus.Confirmed || this.props.period.endAt > now) {
      return false;
    }
    this.props = { ...this.props, status: ReservationStatus.Completed };
    return true;
  }

  private isPendingExpired(now: Date): boolean {
    return (
      this.props.status === ReservationStatus.Pending &&
      this.props.expiresAt !== undefined &&
      this.props.expiresAt <= now
    );
  }

  private assertStatus(allowed: ReservationStatus[], action: string): void {
    if (!allowed.includes(this.props.status)) {
      throw new ReservationInvalidTransitionError(this.props.status, action);
    }
  }

  private transition(
    status: ReservationStatus,
    now: Date,
    Event: new (
      reservationId: string,
      condominiumId: string,
      spaceId: string,
      unitId: string,
      status: string,
      occurredAt: Date,
    ) => DomainEvent,
  ): void {
    this.props = { ...this.props, status, expiresAt: undefined };
    this.record(
      new Event(
        this.id,
        this.props.condominiumId,
        this.props.spaceId,
        this.props.unitId,
        status,
        now,
      ),
    );
  }

  get isActive(): boolean {
    return ACTIVE_STATUSES.includes(this.props.status);
  }

  get condominiumId(): string {
    return this.props.condominiumId;
  }

  get spaceId(): string {
    return this.props.spaceId;
  }

  get unitId(): string {
    return this.props.unitId;
  }

  get requestedByUserId(): string {
    return this.props.requestedByUserId;
  }

  get status(): ReservationStatus {
    return this.props.status;
  }

  get period(): DateRange {
    return this.props.period;
  }

  get expiresAt(): Date | undefined {
    return this.props.expiresAt;
  }

  get guests(): readonly ReservationGuest[] {
    return this.props.guests;
  }

  get guestCount(): number {
    return this.props.guests.length;
  }

  get visitorVehicles(): readonly VisitorVehicle[] {
    return this.props.visitorVehicles;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }
}
