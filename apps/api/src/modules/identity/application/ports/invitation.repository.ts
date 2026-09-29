import type { Invitation } from '../../domain/entities/invitation';

export const INVITATION_REPOSITORY = Symbol('InvitationRepository');

export interface InvitationRepository {
  // Busca por hash aceita qualquer estado: é assim que convite usado ou expirado é distinguido.
  findByTokenHash(tokenHash: string): Promise<Invitation | null>;
  findPendingByCondominium(condominiumId: string): Promise<Invitation[]>;
  save(invitation: Invitation): Promise<void>;
}
