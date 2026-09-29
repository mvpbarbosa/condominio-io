import type { DateRange } from '../../../../shared/domain/value-objects/date-range';

export const RESERVATION_OCCUPANCY = Symbol('ReservationOccupancy');

// Leitura dos períodos já ocupados por reserva ativa (PENDING ou CONFIRMED), os mesmos estados que
// a constraint de exclusão protege.
export interface ReservationOccupancy {
  findOccupied(spaceId: string, window: DateRange): Promise<DateRange[]>;
}
