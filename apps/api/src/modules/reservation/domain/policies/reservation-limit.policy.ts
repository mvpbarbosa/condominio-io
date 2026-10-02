import { ReservationPolicyViolationError, ReservationRule } from '../errors';
import type { ReservationRules } from '../value-objects/reservation-rules';

// ReservationLimitPolicy (RN-038): máximo de reservas da unidade no espaço dentro do mês local da
// reserva. Sem limite configurado, não há restrição.
export function assertReservationLimit(
  rules: ReservationRules,
  reservationsInPeriod: number,
): void {
  if (rules.reservationLimit === undefined) return;
  if (reservationsInPeriod >= rules.reservationLimit) {
    throw new ReservationPolicyViolationError(ReservationRule.Limit, 'unitId');
  }
}
