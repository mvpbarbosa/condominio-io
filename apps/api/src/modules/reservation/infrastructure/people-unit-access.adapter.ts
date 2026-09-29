import { Inject, Injectable } from '@nestjs/common';
import {
  UNIT_REPOSITORY,
  type UnitRepository,
} from '../../condominium/application/ports/unit.repository';
import {
  PERSON_UNIT_REPOSITORY,
  type PersonUnitRepository,
} from '../../people/application/ports/person-unit.repository';
import type { UnitAccess } from '../application/ports/unit-access';

@Injectable()
export class PeopleUnitAccessAdapter implements UnitAccess {
  constructor(
    @Inject(UNIT_REPOSITORY) private readonly units: UnitRepository,
    @Inject(PERSON_UNIT_REPOSITORY) private readonly links: PersonUnitRepository,
  ) {}

  async unitExistsInCondominium(unitId: string, condominiumId: string): Promise<boolean> {
    return (await this.units.findByIdForCondominium(unitId, condominiumId)) !== null;
  }

  unitIdsForUser(userId: string, condominiumId: string): Promise<string[]> {
    return this.links.findUnitIdsForUser(userId, condominiumId);
  }
}
