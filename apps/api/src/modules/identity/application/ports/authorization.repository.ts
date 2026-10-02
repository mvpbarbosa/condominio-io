export const AUTHORIZATION_REPOSITORY = Symbol('AuthorizationRepository');

export interface CondominiumAccess {
  membershipId: string;
  condominiumId: string;
  tenantId: string;
  // Fuso do condomínio do contexto: use cases que calculam "hoje" ou horário local usam este.
  timezone: string;
  permissions: string[];
}

// Contexto de cada condomínio em que o usuário entra: nome, papéis e o que ele pode fazer ali, para o
// cliente montar a navegação. A permissão continua sendo conferida no servidor a cada requisição.
export interface MembershipContext {
  membershipId: string;
  condominiumId: string;
  condominiumName: string;
  timezone: string;
  roles: { id: string; name: string }[];
  permissions: string[];
}

export interface AuthorizationRepository {
  // Somente membership ativa: suspensa não dá acesso (docs/03).
  findCondominiumAccess(userId: string, condominiumId: string): Promise<CondominiumAccess | null>;
  findPlatformPermissions(userId: string): Promise<string[]>;
  // Só membership ativa, em tenant ativo, como findCondominiumAccess.
  findMembershipContexts(userId: string): Promise<MembershipContext[]>;
}
