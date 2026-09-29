export const AUTHORIZATION_REPOSITORY = Symbol('AuthorizationRepository');

export interface CondominiumAccess {
  membershipId: string;
  condominiumId: string;
  tenantId: string;
  permissions: string[];
}

export interface AuthorizationRepository {
  // Somente membership ativa: suspensa não dá acesso (docs/03).
  findCondominiumAccess(userId: string, condominiumId: string): Promise<CondominiumAccess | null>;
  findPlatformPermissions(userId: string): Promise<string[]>;
}
