import { isWithinAdvance } from '../../../../shared/domain/advance-window';
import { ReservationPolicyViolationError, ReservationRule } from '../errors';
import type { ReservationRules } from '../value-objects/reservation-rules';

// ReservationAdvancePolicy: antecedência mínima e máxima configuradas no espaço. Com mínima zero,
// continua impossível reservar no passado.
export function assertReservationAdvance(rules: ReservationRules, startAt: Date, now: Date): void {
  if (!isWithinAdvance(rules, startAt, now)) {
    throw new ReservationPolicyViolationError(ReservationRule.Advance, 'startAt');
  }
}
