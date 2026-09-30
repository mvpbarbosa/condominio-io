import { Injectable } from '@nestjs/common';
import { isExclusionViolation } from '../../../../core/database/postgres-errors';
import { PrismaService } from '../../../../core/database/prisma.service';
import { type Page, type PageRequest, pageOffset, toPage } from '../../../../core/pagination/page';
import type { Prisma } from '../../../../generated/prisma/client';
import { DateRange } from '../../../../shared/domain/value-objects/date-range';
import type {
  ReservationFilter,
  ReservationRepository,
} from '../../application/ports/reservation.repository';
import type { Reservation } from '../../domain/entities/reservation';
import { ACTIVE_STATUSES, ReservationStatus } from '../../domain/entities/reservation-status';
import { ReservationConflictError } from '../../domain/errors';
import { RESERVATION_INCLUDE, toReservation } from '../persistence-mappers/reservation.mappers';

const NO_OVERLAP_CONSTRAINT = 'reservations_no_overlap';

export function spaceWriteLockKey(spaceId: string): string {
  return `reservation:space:${spaceId}`;
}

function unitCondition(filter: ReservationFilter): Prisma.ReservationWhereInput {
  if (filter.allowedUnitIds === null) {
    return filter.unitId ? { unitId: filter.unitId } : {};
  }
  // Morador só enxerga as próprias unidades, mesmo que peça outra pelo filtro.
  const allowed = filter.unitId
    ? filter.allowedUnitIds.filter((id) => id === filter.unitId)
    : filter.allowedUnitIds;
  return { unitId: { in: allowed } };
}

@Injectable()
export class PrismaReservationRepository implements ReservationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByIdForCondominium(id: string, condominiumId: string): Promise<Reservation | null> {
    const row = await this.prisma.client().reservation.findFirst({
      where: { id, condominiumId },
      include: RESERVATION_INCLUDE,
    });
    return row ? toReservation(row) : null;
  }

  async findPage(filter: ReservationFilter, page: PageRequest): Promise<Page<Reservation>> {
    const where: Prisma.ReservationWhereInput = {
      condominiumId: filter.condominiumId,
      ...unitCondition(filter),
      ...(filter.spaceId ? { spaceId: filter.spaceId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.from || filter.to
        ? {
            startAt: {
              ...(filter.from ? { gte: filter.from } : {}),
              ...(filter.to ? { lt: filter.to } : {}),
            },
          }
        : {}),
    };
    const field = page.sort?.field === 'createdAt' ? 'createdAt' : 'startAt';

    const [rows, total] = await Promise.all([
      this.prisma.client().reservation.findMany({
        where,
        include: RESERVATION_INCLUDE,
        orderBy: [{ [field]: page.sort?.direction ?? 'asc' }, { id: 'asc' }],
        skip: pageOffset(page),
        take: page.limit,
      }),
      this.prisma.client().reservation.count({ where }),
    ]);
    return toPage(rows.map(toReservation), total, page);
  }

  async findActiveOverlapping(spaceId: string, period: DateRange): Promise<DateRange[]> {
    const rows = await this.prisma.client().reservation.findMany({
      where: {
        spaceId,
        status: { in: ACTIVE_STATUSES },
        startAt: { lt: period.endAt },
        endAt: { gt: period.startAt },
      },
      select: { startAt: true, endAt: true },
    });
    return rows.map((row) => DateRange.create(row.startAt, row.endAt));
  }

  countForUnit(
    unitId: string,
    spaceId: string,
    window: DateRange,
    statuses: ReservationStatus[],
  ): Promise<number> {
    return this.prisma.client().reservation.count({
      where: {
        unitId,
        spaceId,
        status: { in: statuses },
        startAt: { gte: window.startAt, lt: window.endAt },
      },
    });
  }

  async findExpiredPending(now: Date, limit: number): Promise<Reservation[]> {
    const rows = await this.prisma.client().reservation.findMany({
      where: { status: ReservationStatus.Pending, expiresAt: { lte: now } },
      include: RESERVATION_INCLUDE,
      orderBy: { expiresAt: 'asc' },
      take: limit,
    });
    return rows.map(toReservation);
  }

  async findFinishedConfirmed(now: Date, limit: number): Promise<Reservation[]> {
    const rows = await this.prisma.client().reservation.findMany({
      where: { status: ReservationStatus.Confirmed, endAt: { lte: now } },
      include: RESERVATION_INCLUDE,
      orderBy: { endAt: 'asc' },
      take: limit,
    });
    return rows.map(toReservation);
  }

  async save(reservation: Reservation): Promise<void> {
    const data = {
      status: reservation.status,
      expiresAt: reservation.expiresAt ?? null,
      guestCount: reservation.guestCount,
    };

    try {
      await this.prisma.runInTransaction(async () => {
        const tx = this.prisma.client();
        // Duas gravações simultâneas no mesmo espaço podem esperar uma pela outra na checagem da
        // constraint de exclusão, e o Postgres aborta uma delas por deadlock em vez de responder
        // 23P01. A trava por espaço, solta no fim da transação, põe essas gravações em fila.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${spaceWriteLockKey(reservation.spaceId)}, 0))`;
        await tx.reservation.upsert({
          where: { id: reservation.id },
          create: {
            id: reservation.id,
            condominiumId: reservation.condominiumId,
            spaceId: reservation.spaceId,
            unitId: reservation.unitId,
            requestedByUserId: reservation.requestedByUserId,
            startAt: reservation.period.startAt,
            endAt: reservation.period.endAt,
            createdAt: reservation.createdAt,
            ...data,
          },
          update: data,
        });

        // Convidados e veículos não mudam depois da criação, mas regravar mantém o save
        // idempotente e o aggregate como fonte da verdade.
        await tx.reservationGuest.deleteMany({ where: { reservationId: reservation.id } });
        await tx.reservationVisitorVehicle.deleteMany({
          where: { reservationId: reservation.id },
        });
        if (reservation.guests.length > 0) {
          await tx.reservationGuest.createMany({
            data: reservation.guests.map((guest) => ({
              id: guest.id,
              reservationId: reservation.id,
              name: guest.name,
              phone: guest.phone ?? null,
            })),
          });
        }
        if (reservation.visitorVehicles.length > 0) {
          await tx.reservationVisitorVehicle.createMany({
            data: reservation.visitorVehicles.map((vehicle) => ({
              id: vehicle.id,
              reservationId: reservation.id,
              plate: vehicle.plate.value,
              model: vehicle.model ?? null,
            })),
          });
        }
      });
    } catch (error) {
      // A constraint de exclusão é a fonte final contra corrida (docs/01 seção 7).
      if (isExclusionViolation(error, NO_OVERLAP_CONSTRAINT)) {
        throw new ReservationConflictError();
      }
      throw error;
    }
  }
}
