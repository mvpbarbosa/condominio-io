import type { CondominiumAccess } from '../application/ports/authorization.repository';

export interface AuthenticatedUser {
  userId: string;
  tenantId: string;
}

export interface AuthenticatedRequest {
  auth?: AuthenticatedUser;
  condominium?: CondominiumAccess;
  platformPermissions?: string[];
  headers: Record<string, string | string[] | undefined>;
  params?: Record<string, string | undefined>;
}

// Rota aninhada em condomínio informa o contexto pelo path; as demais usam o header.
export const CONDOMINIUM_PARAM = 'condominiumId';

export const CONDOMINIUM_HEADER = 'x-condominium-id';
