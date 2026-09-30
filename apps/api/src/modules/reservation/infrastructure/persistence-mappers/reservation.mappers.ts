import { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { LicensePlate } from '../../../../shared/domain/value-objects/license-plate';
import { Reservation } from '../../domain/entities/reservation';
import type { ReservationStatus } from '../../domain/entities/reservation-status';

export interface ReservationRow {
  id: string;
  condominiumId: string;
  spaceId: string;
  unitId: string;
  requestedByUserId: string;
  status: string;
  startAt: Date;
  endAt: Date;
  expiresAt: Date | null;
  createdAt: Date;
  guests: { id: string; name: string; phone: string | null }[];
  visitorVehicles: { id: string; plate: string; model: string | null }[];
}

export const RESERVATION_INCLUDE = {
  guests: { orderBy: { name: 'asc' as const } },
  visitorVehicles: { orderBy: { plate: 'asc' as const } },
};

export function toReservation(row: ReservationRow): Reservation {
  return Reservation.restore(row.id, {
    condominiumId: row.condominiumId,
    spaceId: row.spaceId,
    unitId: row.unitId,
    requestedByUserId: row.requestedByUserId,
    status: row.status as ReservationStatus,
    period: DateRange.create(row.startAt, row.endAt),
    expiresAt: row.expiresAt ?? undefined,
    guests: row.guests.map((guest) => ({
      id: guest.id,
      name: guest.name,
      phone: guest.phone ?? undefined,
    })),
    visitorVehicles: row.visitorVehicles.map((vehicle) => ({
      id: vehicle.id,
      plate: LicensePlate.create(vehicle.plate),
      model: vehicle.model ?? undefined,
    })),
    createdAt: row.createdAt,
  });
}
