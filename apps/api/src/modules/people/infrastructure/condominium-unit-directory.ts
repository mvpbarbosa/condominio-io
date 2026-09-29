import { Inject, Injectable } from '@nestjs/common';
import {
  UNIT_REPOSITORY,
  type UnitRepository,
} from '../../condominium/application/ports/unit.repository';
import type { UnitDirectory, UnitView } from '../application/ports/unit-directory';

@Injectable()
export class CondominiumUnitDirectory implements UnitDirectory {
  constructor(@Inject(UNIT_REPOSITORY) private readonly units: UnitRepository) {}

  async findInCondominium(unitId: string, condominiumId: string): Promise<UnitView | null> {
    const unit = await this.units.findByIdForCondominium(unitId, condominiumId);
    return unit ? { id: unit.id, identifier: unit.identifier, blockId: unit.blockId } : null;
  }
}
