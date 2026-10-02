import { Inject, Injectable } from '@nestjs/common';
import type { Invitation } from '../../domain/entities/invitation';
import { INVITATION_REPOSITORY, type InvitationRepository } from '../ports/invitation.repository';

@Injectable()
export class ListInvitationsUseCase {
  constructor(@Inject(INVITATION_REPOSITORY) private readonly invitations: InvitationRepository) {}

  execute(condominiumId: string): Promise<Invitation[]> {
    return this.invitations.findPendingByCondominium(condominiumId);
  }
}
