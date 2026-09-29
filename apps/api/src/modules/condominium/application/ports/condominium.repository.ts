import type { Condominium } from '../../domain/entities/condominium';

export const CONDOMINIUM_REPOSITORY = Symbol('CondominiumRepository');

export interface CondominiumRepository {
  findByIdForTenant(id: string, tenantId: string): Promise<Condominium | null>;
  existsWithDocument(tenantId: string, document: string): Promise<boolean>;
  save(condominium: Condominium): Promise<void>;
}
