import type { Invitation } from '../entities/invitation';

// docs/01 seção 5: convite válido é PENDING e dentro da validade.
export function invitationIsValid(invitation: Invitation, now: Date): boolean {
  return invitation.isUsable(now);
}
