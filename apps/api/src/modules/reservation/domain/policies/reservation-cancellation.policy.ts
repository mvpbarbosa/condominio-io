import { ReservationPolicyViolationError, ReservationRule } from '../errors';
import type { ReservationRules } from '../value-objects/reservation-rules';

const MS_PER_MINUTE = 60_000;

// ReservationCancellationPolicy (RN-046): o solicitante cancela se o espaço permite e se ainda está
// dentro da antecedência mínima. Quem administra reservas cancela sempre, porque é quem resolve
// os casos que a regra não cobre.
export function assertCancellationAllowed(
  rules: ReservationRules,
  startAt: Date,
  now: Date,
  administrative: boolean,
): void {
  if (administrative) return;

  const minutesAhead = (startAt.getTime() - now.getTime()) / MS_PER_MINUTE;
  const policy = rules.cancellationPolicy;
  if (!policy.allowCancellation || minutesAhead < policy.minimumCancellationAdvance) {
    throw new ReservationPolicyViolationError(ReservationRule.Cancellation, 'reservationId');
  }
}
