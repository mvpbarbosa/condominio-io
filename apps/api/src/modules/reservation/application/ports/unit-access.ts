export const UNIT_ACCESS = Symbol('UnitAccess');

export interface UnitAccess {
  unitExistsInCondominium(unitId: string, condominiumId: string): Promise<boolean>;
  // Unidades com vínculo aberto do usuário no condomínio (RN-037).
  unitIdsForUser(userId: string, condominiumId: string): Promise<string[]>;
}
