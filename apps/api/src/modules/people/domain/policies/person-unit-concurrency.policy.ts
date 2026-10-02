import type { PersonUnit } from '../entities/person-unit';
import { OCCUPANCY_RELATIONS, type RelationType } from '../entities/person-unit';
import { PersonUnitConflictError, PersonUnitDuplicatedError } from '../errors';

export interface PersonUnitConcurrencyInput {
  existingLinks: PersonUnit[];
  unitId: string;
  relationType: RelationType;
  on: Date;
}

// RN-008 vive aqui, e não como constraint de banco, porque depende do tipo de vínculo: ocupação
// (morador, inquilino, dependente) é exclusiva; propriedade não.
export function assertPersonUnitConcurrency(input: PersonUnitConcurrencyInput): void {
  const active = input.existingLinks.filter((link) => link.isActiveOn(input.on));

  const duplicated = active.some(
    (link) => link.unitId === input.unitId && link.relationType === input.relationType,
  );
  if (duplicated) {
    throw new PersonUnitDuplicatedError();
  }

  if (!OCCUPANCY_RELATIONS.includes(input.relationType)) {
    return;
  }

  const occupiesAnotherUnit = active.some(
    (link) => link.isOccupancy && link.unitId !== input.unitId,
  );
  if (occupiesAnotherUnit) {
    throw new PersonUnitConflictError();
  }
}
