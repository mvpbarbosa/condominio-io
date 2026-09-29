export const UNIT_DIRECTORY = Symbol('UnitDirectory');

export interface UnitView {
  id: string;
  identifier: string;
  blockId?: string;
}

// Unit pertence ao módulo de condomínio; aqui só se confirma que ela existe no condomínio do
// contexto antes de criar vínculo.
export interface UnitDirectory {
  findInCondominium(unitId: string, condominiumId: string): Promise<UnitView | null>;
}
