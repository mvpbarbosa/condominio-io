import { Inject, Injectable } from '@nestjs/common';
import type { Page, PageRequest } from '../../../../core/pagination/page';
import type { Unit } from '../../domain/entities/unit';
import { UNIT_REPOSITORY, type UnitFilter, type UnitRepository } from '../ports/unit.repository';

@Injectable()
export class ListUnitsUseCase {
  constructor(@Inject(UNIT_REPOSITORY) private readonly units: UnitRepository) {}

  execute(filter: UnitFilter, page: PageRequest): Promise<Page<Unit>> {
    return this.units.findPage(filter, page);
  }
}
