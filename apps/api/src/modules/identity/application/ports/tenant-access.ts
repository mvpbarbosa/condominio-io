export const TENANT_ACCESS = Symbol('TenantAccess');

// Situação do tenant vista pelo identity: tenant suspenso ou cancelado não abre sessão (ADR-0021).
export interface TenantAccess {
  isActive(tenantId: string): Promise<boolean>;
  // Convite da plataforma não tem tenant de contexto: o tenant sai do condomínio.
  tenantOfCondominium(condominiumId: string): Promise<string | null>;
}
