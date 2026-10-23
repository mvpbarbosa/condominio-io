import { Inject, Injectable } from '@nestjs/common';
import { Cpf } from '../../../../shared/domain/value-objects/cpf';
import type { RelationType } from '../../domain/entities/person-unit';
import { ResidentNotFoundError } from '../../domain/errors';
import { PERSON_DIRECTORY, type PersonDirectory } from '../ports/person-directory';
import { PERSON_UNIT_REPOSITORY, type PersonUnitRepository } from '../ports/person-unit.repository';
import { UNIT_DIRECTORY, type UnitDirectory } from '../ports/unit-directory';

export interface FindResidentByCpfCommand {
  tenantId: string;
  condominiumId: string;
  cpf: string;
}

export interface ResidentMatch {
  personId: string;
  fullName: string;
  phone?: string;
  units: { unitId: string; identifier: string; blockId?: string; relationType: RelationType }[];
}

// Quem convida digita o CPF e a tela completa o resto, para o acesso cair no cadastro que já existe
// em vez de criar outra pessoa. Só aparece quem tem vínculo aberto neste condomínio: o tenant pode
// ter outros, e o cadastro de lá não é deste síndico.
@Injectable()
export class FindResidentByCpfUseCase {
  constructor(
    @Inject(PERSON_DIRECTORY) private readonly people: PersonDirectory,
    @Inject(PERSON_UNIT_REPOSITORY) private readonly links: PersonUnitRepository,
    @Inject(UNIT_DIRECTORY) private readonly units: UnitDirectory,
  ) {}

  async execute(command: FindResidentByCpfCommand): Promise<ResidentMatch> {
    const cpf = Cpf.create(command.cpf);
    const person = await this.people.findByCpf(cpf.digits, command.tenantId);
    if (!person) {
      throw new ResidentNotFoundError();
    }

    const open = (await this.links.findByPerson(person.id)).filter((link) => !link.endDate);
    const units: ResidentMatch['units'] = [];
    for (const link of open) {
      const unit = await this.units.findInCondominium(link.unitId, command.condominiumId);
      if (unit) {
        units.push({
          unitId: unit.id,
          identifier: unit.identifier,
          blockId: unit.blockId,
          relationType: link.relationType,
        });
      }
    }
    if (units.length === 0) {
      throw new ResidentNotFoundError();
    }

    return { personId: person.id, fullName: person.fullName, phone: person.phone, units };
  }
}
