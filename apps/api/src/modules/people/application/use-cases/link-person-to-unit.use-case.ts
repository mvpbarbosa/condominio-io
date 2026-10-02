import { Inject, Injectable } from '@nestjs/common';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import { localDateOnly } from '../../../../shared/domain/local-time';
import { PersonUnit, type RelationType } from '../../domain/entities/person-unit';
import { PersonUnitLinked } from '../../domain/events/person-unit-linked.event';
import { ResidentNotFoundError, UnitNotFoundError } from '../../domain/errors';
import { assertPersonUnitConcurrency } from '../../domain/policies/person-unit-concurrency.policy';
import { CLOCK, type Clock } from '../../../identity/application/ports/clock';
import { PERSON_DIRECTORY, type PersonDirectory } from '../ports/person-directory';
import { PERSON_UNIT_REPOSITORY, type PersonUnitRepository } from '../ports/person-unit.repository';
import { UNIT_DIRECTORY, type UnitDirectory } from '../ports/unit-directory';

export interface LinkPersonToUnitCommand {
  tenantId: string;
  condominiumId: string;
  personId: string;
  unitId: string;
  relationType: RelationType;
  // Fuso do condomínio: sem data informada, o vínculo começa no "hoje" local, não no do UTC.
  timeZone: string;
  startDate?: Date;
}

@Injectable()
export class LinkPersonToUnitUseCase {
  constructor(
    @Inject(PERSON_UNIT_REPOSITORY) private readonly links: PersonUnitRepository,
    @Inject(PERSON_DIRECTORY) private readonly people: PersonDirectory,
    @Inject(UNIT_DIRECTORY) private readonly units: UnitDirectory,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: LinkPersonToUnitCommand): Promise<PersonUnit> {
    const person = await this.people.findById(command.personId, command.tenantId);
    if (!person) {
      throw new ResidentNotFoundError();
    }
    if (!(await this.units.findInCondominium(command.unitId, command.condominiumId))) {
      throw new UnitNotFoundError();
    }

    const now = this.clock.now();
    const startDate = command.startDate ?? localDateOnly(command.timeZone, now);
    assertPersonUnitConcurrency({
      existingLinks: await this.links.findByPerson(command.personId),
      unitId: command.unitId,
      relationType: command.relationType,
      on: startDate,
    });

    const link = PersonUnit.link({
      personId: command.personId,
      unitId: command.unitId,
      relationType: command.relationType,
      startDate,
      now,
    });
    await this.links.save(link);
    await this.events.publishAll([
      new PersonUnitLinked(link.id, link.personId, link.unitId, link.relationType, now),
    ]);

    return link;
  }
}
