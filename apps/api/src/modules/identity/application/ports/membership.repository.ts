import type { CondominiumMembership } from '../../domain/entities/condominium-membership';
import type { PermissionKey } from '../../domain/permissions';

export const MEMBERSHIP_REPOSITORY = Symbol('MembershipRepository');

// Permite perguntar quem sobra depois de uma mudança ainda não gravada.
export interface HolderExclusion {
  membershipId?: string;
  roleId?: string;
}

export interface MembershipRepository {
  findActiveByUser(userId: string): Promise<CondominiumMembership[]>;
  findForUserAndCondominium(
    userId: string,
    condominiumId: string,
  ): Promise<CondominiumMembership | null>;
  findByIdForCondominium(id: string, condominiumId: string): Promise<CondominiumMembership | null>;
  // Membros ativos, de usuário ativo, que têm a permissão por algum papel.
  countActiveWithPermission(
    condominiumId: string,
    permission: PermissionKey,
    excluding?: HolderExclusion,
  ): Promise<number>;
  // Põe em fila, até o fim da transação corrente, as mudanças que podem tirar a capacidade
  // administrativa do condomínio (RN-065).
  lockAdministration(condominiumId: string): Promise<void>;
  save(membership: CondominiumMembership): Promise<void>;
}
