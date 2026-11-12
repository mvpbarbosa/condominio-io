import type { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { ReservationPolicyViolationError, ReservationRule } from '../errors';
import type { ReservationRules } from '../value-objects/reservation-rules';

// ReservationDurationPolicy: a reserva tem exatamente a duração configurada, a mesma dos horários
// que a disponibilidade oferece. No período inteiro, a duração é a da faixa do dia, que a grade
// confere ao exigir o horário exato.
export function assertReservationDuration(rules: ReservationRules, period: DateRange): void {
  if (rules.reservationMode === 'FULL_PERIOD') return;
  if (period.durationMinutes !== rules.reservationDuration) {
    throw new ReservationPolicyViolationError(ReservationRule.Duration, 'endAt');
  }
}
