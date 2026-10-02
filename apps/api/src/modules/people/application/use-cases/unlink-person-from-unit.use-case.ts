import { Inject, Injectable } from '@nestjs/common';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import { CLOCK, type Clock } from '../../../identity/application/ports/clock';
import { localDateOnly } from '../../../../shared/domain/local-time';
import type { PersonUnit } from '../../domain/entities/person-unit';
import { PersonUnitUnlinked } from '../../domain/events/person-unit-unlinked.event';
import { PersonUnitNotFoundError, UnitNotFoundError } from '../../domain/errors';
import { PERSON_UNIT_REPOSITORY, type PersonUnitRepository } from '../ports/person-unit.repository';
import { UNIT_DIRECTORY, type UnitDirectory } from '../ports/unit-directory';

export interface UnlinkPersonFromUnitCommand {
  condominiumId: string;
  personId: string;
  unitId: string;
  timeZone: string;
  endDate?: Date;
}

// Encerrar é preencher endDate: o vínculo continua no histórico (RN-008, docs/01 seção 2.3).
@Injectable()
export class UnlinkPersonFromUnitUseCase {
  constructor(
    @Inject(PERSON_UNIT_REPOSITORY) private readonly links: PersonUnitRepository,
    @Inject(UNIT_DIRECTORY) private readonly units: UnitDirectory,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: UnlinkPersonFromUnitCommand): Promise<PersonUnit> {
    if (!(await this.units.findInCondominium(command.unitId, command.condominiumId))) {
      throw new UnitNotFoundError();
    }

    const link = await this.links.findActiveByPersonAndUnit(command.personId, command.unitId);
    if (!link) {
      throw new PersonUnitNotFoundError();
    }

    const now = this.clock.now();
    link.end(command.endDate ?? localDateOnly(command.timeZone, now));
    await this.links.save(link);
    await this.events.publishAll([
      new PersonUnitUnlinked(link.id, link.personId, link.unitId, now),
    ]);

    return link;
  }
}
