export const TENANT_REPOSITORY = Symbol('TenantRepository');

// Leitura mínima: o dono de Tenant é o módulo de plataforma, este contexto só precisa saber se o
// tenant existe e está ativo antes de criar um condomínio nele.
export interface TenantRepository {
  isActive(tenantId: string): Promise<boolean>;
}
