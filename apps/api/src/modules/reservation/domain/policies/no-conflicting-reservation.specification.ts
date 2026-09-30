import type { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { ReservationConflictError } from '../errors';

// NoConflictingReservationSpecification (RN-039): checagem de aplicação para responder cedo. A
// constraint de exclusão do Postgres continua sendo a garantia contra corrida (docs/01 seção 7).
export function assertNoConflict(occupied: DateRange[], period: DateRange): void {
  if (occupied.some((range) => range.overlaps(period))) {
    throw new ReservationConflictError();
  }
}
