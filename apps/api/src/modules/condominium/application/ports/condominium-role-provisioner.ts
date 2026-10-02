export const CONDOMINIUM_ROLE_PROVISIONER = Symbol('CondominiumRoleProvisioner');

// Onboarding precisa dos papéis padrão (sindico, administrador, morador) para que o primeiro
// convite já consiga dar um papel a alguém. O catálogo vive no identity, então este contexto
// depende de um port e não da implementação (ADR-0011).
export interface CondominiumRoleProvisioner {
  provisionDefaultRoles(condominiumId: string): Promise<void>;
}
