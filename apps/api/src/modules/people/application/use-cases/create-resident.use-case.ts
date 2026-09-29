import { Inject, Injectable } from '@nestjs/common';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import { Cpf } from '../../../../shared/domain/value-objects/cpf';
import { localDateOnly } from '../../../../shared/domain/local-time';
import { Phone } from '../../../../shared/domain/value-objects/phone';
import { CLOCK, type Clock } from '../../../identity/application/ports/clock';
import { PersonUnit, type RelationType } from '../../domain/entities/person-unit';
import { PersonUnitLinked } from '../../domain/events/person-unit-linked.event';
import { UnitNotFoundError } from '../../domain/errors';
import { assertPersonUnitConcurrency } from '../../domain/policies/person-unit-concurrency.policy';
import { PERSON_DIRECTORY, type PersonDirectory, type PersonView } from '../ports/person-directory';
import { PERSON_UNIT_REPOSITORY, type PersonUnitRepository } from '../ports/person-unit.repository';
import { UNIT_DIRECTORY, type UnitDirectory } from '../ports/unit-directory';

export interface CreateResidentCommand {
  tenantId: string;
  condominiumId: string;
  fullName: string;
  unitId: string;
  relationType: RelationType;
  // Fuso do condomínio: sem data informada, o vínculo começa no "hoje" local, não no do UTC.
  timeZone: string;
  phone?: string;
  cpf?: string;
  startDate?: Date;
}

export interface CreateResidentResult {
  person: PersonView;
  link: PersonUnit;
}

@Injectable()
export class CreateResidentUseCase {
  constructor(
    @Inject(PERSON_UNIT_REPOSITORY) private readonly links: PersonUnitRepository,
    @Inject(PERSON_DIRECTORY) private readonly people: PersonDirectory,
    @Inject(UNIT_DIRECTORY) private readonly units: UnitDirectory,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: CreateResidentCommand): Promise<CreateResidentResult> {
    const phone = command.phone ? Phone.create(command.phone).value : undefined;
    const cpf = command.cpf ? Cpf.create(command.cpf).digits : undefined;

    if (!(await this.units.findInCondominium(command.unitId, command.condominiumId))) {
      throw new UnitNotFoundError();
    }

    const now = this.clock.now();
    const startDate = command.startDate ?? localDateOnly(command.timeZone, now);
    // Mesma pessoa física não vira duas Person no tenant: o CPF reaproveita o cadastro (RN-007).
    const existing = cpf ? await this.people.findByCpf(cpf, command.tenantId) : null;
    if (existing) {
      assertPersonUnitConcurrency({
        existingLinks: await this.links.findByPerson(existing.id),
        unitId: command.unitId,
        relationType: command.relationType,
        on: startDate,
      });
    }

    const result = await this.transaction.run(async () => {
      const person =
        existing ??
        (await this.people.create({
          tenantId: command.tenantId,
          fullName: command.fullName,
          phone,
          cpf,
        }));

      const link = PersonUnit.link({
        personId: person.id,
        unitId: command.unitId,
        relationType: command.relationType,
        startDate,
        now,
      });
      await this.links.save(link);
      return { person, link };
    });

    await this.events.publishAll([
      new PersonUnitLinked(
        result.link.id,
        result.link.personId,
        result.link.unitId,
        result.link.relationType,
        now,
      ),
    ]);

    return result;
  }
}
