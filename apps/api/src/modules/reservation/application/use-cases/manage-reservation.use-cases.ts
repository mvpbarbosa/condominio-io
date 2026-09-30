import { Inject, Injectable } from '@nestjs/common';
import type { Page, PageRequest } from '../../../../core/pagination/page';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import { CLOCK, type Clock } from '../../../identity/application/ports/clock';
import type { Reservation } from '../../domain/entities/reservation';
import type { ReservationStatus } from '../../domain/entities/reservation-status';
import {
  ReservableSpaceNotFoundError,
  ReservationNotFoundError,
  ReservationNotOwnedError,
} from '../../domain/errors';
import { assertCancellationAllowed } from '../../domain/policies/reservation-cancellation.policy';
import {
  RESERVABLE_SPACE_CATALOG,
  type ReservableSpaceCatalog,
} from '../ports/reservable-space-catalog';
import {
  RESERVATION_REPOSITORY,
  type ReservationRepository,
} from '../ports/reservation.repository';
import { UNIT_ACCESS, type UnitAccess } from '../ports/unit-access';

async function loadReservation(
  reservations: ReservationRepository,
  id: string,
  condominiumId: string,
): Promise<Reservation> {
  const reservation = await reservations.findByIdForCondominium(id, condominiumId);
  if (!reservation) {
    throw new ReservationNotFoundError();
  }
  return reservation;
}

export interface ReviewReservationCommand {
  condominiumId: string;
  reservationId: string;
}

@Injectable()
export class ApproveReservationUseCase {
  constructor(
    @Inject(RESERVATION_REPOSITORY) private readonly reservations: ReservationRepository,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: ReviewReservationCommand): Promise<Reservation> {
    const reservation = await loadReservation(
      this.reservations,
      command.reservationId,
      command.condominiumId,
    );
    reservation.approve(this.clock.now());
    await this.reservations.save(reservation);
    await this.events.publishAll(reservation.pullDomainEvents());
    return reservation;
  }
}

@Injectable()
export class RejectReservationUseCase {
  constructor(
    @Inject(RESERVATION_REPOSITORY) private readonly reservations: ReservationRepository,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: ReviewReservationCommand): Promise<Reservation> {
    const reservation = await loadReservation(
      this.reservations,
      command.reservationId,
      command.condominiumId,
    );
    reservation.reject(this.clock.now());
    await this.reservations.save(reservation);
    await this.events.publishAll(reservation.pullDomainEvents());
    return reservation;
  }
}

export interface CancelReservationCommand {
  condominiumId: string;
  reservationId: string;
  userId: string;
  administrative: boolean;
}

@Injectable()
export class CancelReservationUseCase {
  constructor(
    @Inject(RESERVATION_REPOSITORY) private readonly reservations: ReservationRepository,
    @Inject(RESERVABLE_SPACE_CATALOG) private readonly spaces: ReservableSpaceCatalog,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: CancelReservationCommand): Promise<Reservation> {
    const reservation = await loadReservation(
      this.reservations,
      command.reservationId,
      command.condominiumId,
    );
    if (!command.administrative && reservation.requestedByUserId !== command.userId) {
      throw new ReservationNotOwnedError();
    }

    const space = await this.spaces.findForReservation(reservation.spaceId, command.condominiumId);
    if (!space) {
      throw new ReservableSpaceNotFoundError();
    }

    const now = this.clock.now();
    assertCancellationAllowed(space.rules, reservation.period.startAt, now, command.administrative);
    reservation.cancel(now);
    await this.reservations.save(reservation);
    await this.events.publishAll(reservation.pullDomainEvents());
    return reservation;
  }
}

export interface ListReservationsCommand {
  condominiumId: string;
  userId: string;
  // Quem administra reservas vê o condomínio inteiro; morador, só as próprias unidades.
  canSeeAll: boolean;
  spaceId?: string;
  unitId?: string;
  status?: ReservationStatus;
  from?: Date;
  to?: Date;
}

@Injectable()
export class ListReservationsUseCase {
  constructor(
    @Inject(RESERVATION_REPOSITORY) private readonly reservations: ReservationRepository,
    @Inject(UNIT_ACCESS) private readonly units: UnitAccess,
  ) {}

  async execute(command: ListReservationsCommand, page: PageRequest): Promise<Page<Reservation>> {
    const allowedUnitIds = command.canSeeAll
      ? null
      : await this.units.unitIdsForUser(command.userId, command.condominiumId);

    return this.reservations.findPage(
      {
        condominiumId: command.condominiumId,
        allowedUnitIds,
        spaceId: command.spaceId,
        unitId: command.unitId,
        status: command.status,
        from: command.from,
        to: command.to,
      },
      page,
    );
  }
}

@Injectable()
export class GetReservationUseCase {
  constructor(
    @Inject(RESERVATION_REPOSITORY) private readonly reservations: ReservationRepository,
    @Inject(UNIT_ACCESS) private readonly units: UnitAccess,
  ) {}

  // Fora do escopo do usuário a resposta é a mesma de inexistente, para não confirmar o id.
  async execute(command: {
    condominiumId: string;
    reservationId: string;
    userId: string;
    canSeeAll: boolean;
  }): Promise<Reservation> {
    const reservation = await loadReservation(
      this.reservations,
      command.reservationId,
      command.condominiumId,
    );
    if (command.canSeeAll) return reservation;

    const allowed = await this.units.unitIdsForUser(command.userId, command.condominiumId);
    if (!allowed.includes(reservation.unitId) && reservation.requestedByUserId !== command.userId) {
      throw new ReservationNotFoundError();
    }
    return reservation;
  }
}

const EXPIRATION_BATCH = 100;

// Chamado pelo job de expiração (RN-043). Idempotente: reserva que já saiu de PENDING é ignorada, e
// rodar duas vezes não duplica evento.
@Injectable()
export class ExpireReservationsUseCase {
  constructor(
    @Inject(RESERVATION_REPOSITORY) private readonly reservations: ReservationRepository,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(): Promise<number> {
    const now = this.clock.now();
    const candidates = await this.reservations.findExpiredPending(now, EXPIRATION_BATCH);
    let expired = 0;
    for (const reservation of candidates) {
      if (!reservation.expire(now)) continue;
      await this.reservations.save(reservation);
      await this.events.publishAll(reservation.pullDomainEvents());
      expired += 1;
    }
    return expired;
  }
}

// Reserva confirmada que já terminou vira COMPLETED. Também idempotente: a transição só acontece
// uma vez e a segunda passada não encontra mais a reserva.
@Injectable()
export class CompleteReservationsUseCase {
  constructor(
    @Inject(RESERVATION_REPOSITORY) private readonly reservations: ReservationRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(): Promise<number> {
    const now = this.clock.now();
    const candidates = await this.reservations.findFinishedConfirmed(now, EXPIRATION_BATCH);
    let completed = 0;
    for (const reservation of candidates) {
      if (!reservation.complete(now)) continue;
      await this.reservations.save(reservation);
      completed += 1;
    }
    return completed;
  }
}
