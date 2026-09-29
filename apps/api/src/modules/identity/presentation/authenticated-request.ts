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
}

export const CONDOMINIUM_HEADER = 'x-condominium-id';
