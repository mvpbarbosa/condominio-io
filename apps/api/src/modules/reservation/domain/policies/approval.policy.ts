import { ReservationStatus } from '../entities/reservation-status';
import type { ReservationRules } from '../value-objects/reservation-rules';

// ApprovalPolicy (RN-044, RN-045): espaço com aprovação nasce PENDING; sem aprovação, confirma na
// hora.
export function initialStatusFor(rules: ReservationRules): ReservationStatus {
  return rules.approvalRequired ? ReservationStatus.Pending : ReservationStatus.Confirmed;
}
