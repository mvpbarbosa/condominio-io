import { Inject, Injectable } from '@nestjs/common';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import { localDateIn, zonedDateTimeToInstant } from '../../../../shared/domain/local-time';
import { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { CLOCK, type Clock } from '../../../identity/application/ports/clock';
import { Reservation } from '../../domain/entities/reservation';
import { COUNTED_STATUSES, ReservationStatus } from '../../domain/entities/reservation-status';
import {
  ReservableSpaceInactiveError,
  ReservableSpaceNotFoundError,
  ReservationPolicyViolationError,
  ReservationRule,
  ReservationUnitNotAllowedError,
  ReservationUnitNotFoundError,
} from '../../domain/errors';
import { initialStatusFor } from '../../domain/policies/approval.policy';
import { assertNoConflict } from '../../domain/policies/no-conflicting-reservation.specification';
import { assertReservationAdvance } from '../../domain/policies/reservation-advance.policy';
import { assertReservationDuration } from '../../domain/policies/reservation-duration.policy';
import { assertReservationLimit } from '../../domain/policies/reservation-limit.policy';
import { assertSpaceCapacity } from '../../domain/policies/space-capacity.policy';
import {
  DEBT_RESERVATION_POLICY,
  type DebtReservationPolicy,
} from '../ports/debt-reservation-policy';
import {
  RESERVABLE_SPACE_CATALOG,
  type ReservableSpace,
  type ReservableSpaceCatalog,
} from '../ports/reservable-space-catalog';
import { RESERVATION_OPTIONS, type ReservationOptions } from '../ports/reservation-options';
import {
  RESERVATION_REPOSITORY,
  type ReservationRepository,
} from '../ports/reservation.repository';
import { UNIT_ACCESS, type UnitAccess } from '../ports/unit-access';

const MS_PER_MINUTE = 60_000;

export interface CreateReservationCommand {
  condominiumId: string;
  timeZone: string;
  userId: string;
  // Quem administra reservas pode reservar para qualquer unidade do condomínio.
  canManageReservations: boolean;
  spaceId: string;
  unitId: string;
  startAt: Date;
  endAt: Date;
  guests?: { name: string; phone?: string }[];
  visitorVehicles?: { plate: string; model?: string }[];
}

// Mês local da reserva, no fuso do condomínio: é o período do limite por unidade (RN-038).
function monthWindow(startAt: Date, timeZone: string): DateRange {
  const [year, month] = localDateIn(timeZone, startAt).split('-').map(Number);
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const next = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
  return DateRange.create(
    zonedDateTimeToInstant(first, 0, timeZone),
    zonedDateTimeToInstant(next, 0, timeZone),
  );
}

@Injectable()
export class CreateReservationUseCase {
  constructor(
    @Inject(RESERVATION_REPOSITORY) private readonly reservations: ReservationRepository,
    @Inject(RESERVABLE_SPACE_CATALOG) private readonly spaces: ReservableSpaceCatalog,
    @Inject(UNIT_ACCESS) private readonly units: UnitAccess,
    @Inject(DEBT_RESERVATION_POLICY) private readonly debt: DebtReservationPolicy,
    @Inject(RESERVATION_OPTIONS) private readonly options: ReservationOptions,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: CreateReservationCommand): Promise<Reservation> {
    const period = DateRange.create(command.startAt, command.endAt);
    const now = this.clock.now();

    const space = await this.loadSpace(command.spaceId, command.condominiumId);
    await this.assertUnitAllowed(command);

    const rules = space.rules;
    assertSpaceCapacity(rules, command.guests?.length ?? 0);
    assertReservationAdvance(rules, period.startAt, now);
    assertReservationDuration(rules, period);
    if (!space.offersSlot(period, command.timeZone)) {
      throw new ReservationPolicyViolationError(ReservationRule.Schedule, 'startAt');
    }

    const reservationsInMonth = await this.reservations.countForUnit(
      command.unitId,
      space.id,
      monthWindow(period.startAt, command.timeZone),
      COUNTED_STATUSES,
    );
    assertReservationLimit(rules, reservationsInMonth);

    if (!(await this.debt.allowsReservation(command.unitId, command.condominiumId))) {
      throw new ReservationPolicyViolationError(ReservationRule.Debt, 'unitId');
    }

    assertNoConflict(await this.reservations.findActiveOverlapping(space.id, period), period);

    const initialStatus = initialStatusFor(rules);
    const reservation = Reservation.request({
      condominiumId: command.condominiumId,
      spaceId: space.id,
      unitId: command.unitId,
      requestedByUserId: command.userId,
      period,
      initialStatus,
      pendingExpiresAt:
        initialStatus === ReservationStatus.Pending
          ? new Date(now.getTime() + this.options.pendingTtlMinutes * MS_PER_MINUTE)
          : undefined,
      guests: command.guests,
      visitorVehicles: command.visitorVehicles,
      now,
    });

    await this.reservations.save(reservation);
    await this.events.publishAll(reservation.pullDomainEvents());
    return reservation;
  }

  private async loadSpace(spaceId: string, condominiumId: string): Promise<ReservableSpace> {
    const space = await this.spaces.findForReservation(spaceId, condominiumId);
    if (!space) {
      throw new ReservableSpaceNotFoundError();
    }
    if (!space.isActive) {
      throw new ReservableSpaceInactiveError();
    }
    return space;
  }

  private async assertUnitAllowed(command: CreateReservationCommand): Promise<void> {
    if (command.canManageReservations) {
      if (!(await this.units.unitExistsInCondominium(command.unitId, command.condominiumId))) {
        throw new ReservationUnitNotFoundError();
      }
      return;
    }
    const allowed = await this.units.unitIdsForUser(command.userId, command.condominiumId);
    if (!allowed.includes(command.unitId)) {
      throw new ReservationUnitNotAllowedError();
    }
  }
}
