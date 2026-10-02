import { Inject, Injectable } from '@nestjs/common';
import type { Page, PageRequest } from '../../../../core/pagination/page';
import { PERSON_UNIT_REPOSITORY, type PersonUnitRepository } from '../ports/person-unit.repository';
import { RESIDENT_QUERY, type ResidentQuery, type ResidentRow } from '../ports/resident-query';

export interface ListResidentsCommand {
  condominiumId: string;
  userId: string;
  // Quem administra moradores vê o condomínio inteiro; os demais, só as próprias unidades.
  canSeeAllUnits: boolean;
  unitId?: string;
  includeEnded?: boolean;
}

@Injectable()
export class ListResidentsUseCase {
  constructor(
    @Inject(RESIDENT_QUERY) private readonly residents: ResidentQuery,
    @Inject(PERSON_UNIT_REPOSITORY) private readonly links: PersonUnitRepository,
  ) {}

  async execute(command: ListResidentsCommand, page: PageRequest): Promise<Page<ResidentRow>> {
    const allowedUnitIds = command.canSeeAllUnits
      ? null
      : await this.links.findUnitIdsForUser(command.userId, command.condominiumId);

    return this.residents.findPage(
      {
        condominiumId: command.condominiumId,
        unitId: command.unitId,
        allowedUnitIds,
        includeEnded: command.includeEnded ?? false,
      },
      page,
    );
  }
}
