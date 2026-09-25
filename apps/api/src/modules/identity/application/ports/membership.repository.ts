import type { CondominiumMembership } from '../../domain/entities/condominium-membership';

export const MEMBERSHIP_REPOSITORY = Symbol('MembershipRepository');

export interface MembershipRepository {
  findActiveByUser(userId: string): Promise<CondominiumMembership[]>;
  findForUserAndCondominium(
    userId: string,
    condominiumId: string,
  ): Promise<CondominiumMembership | null>;
  save(membership: CondominiumMembership): Promise<void>;
}
