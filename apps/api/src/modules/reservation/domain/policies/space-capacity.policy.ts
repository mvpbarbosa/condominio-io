import { ReservationPolicyViolationError, ReservationRule } from '../errors';
import type { ReservationRules } from '../value-objects/reservation-rules';

// SpaceCapacityPolicy (RN-048 a RN-050): convidados cabem no limite e na capacidade do espaço.
export function assertSpaceCapacity(rules: ReservationRules, guestCount: number): void {
  if (guestCount > rules.guestLimit || guestCount > rules.capacity) {
    throw new ReservationPolicyViolationError(ReservationRule.Capacity, 'guests');
  }
}
