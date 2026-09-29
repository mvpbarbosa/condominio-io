import type { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { ReservationPolicyViolationError, ReservationRule } from '../errors';
import type { ReservationRules } from '../value-objects/reservation-rules';

// ReservationDurationPolicy: a reserva tem exatamente a duração configurada, a mesma dos horários
// que a disponibilidade oferece.
export function assertReservationDuration(rules: ReservationRules, period: DateRange): void {
  if (period.durationMinutes !== rules.reservationDuration) {
    throw new ReservationPolicyViolationError(ReservationRule.Duration, 'endAt');
  }
}
