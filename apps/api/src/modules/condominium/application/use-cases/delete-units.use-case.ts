import { Inject, Injectable } from '@nestjs/common';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { CLOCK, type Clock } from '../../../identity/application/ports/clock';
import type { Unit } from '../../domain/entities/unit';
import { UnitNotFoundError } from '../../domain/errors';
import { UnitDeleted } from '../../domain/events/unit-deleted.event';
import { UNIT_USAGE, type UnitUsage, type UnitUsageReason } from '../ports/unit-usage';
import { UNIT_REPOSITORY, type UnitRepository } from '../ports/unit.repository';
import { MAX_UNITS_PER_BATCH } from './create-units-in-bulk.use-case';

export interface DeleteUnitsCommand {
  condominiumId: string;
  unitIds: string[];
}

export interface KeptUnit {
  unitId: string;
  identifier: string;
  blockId?: string;
  reasons: UnitUsageReason[];
}

export interface DeleteUnitsResult {
  deleted: Unit[];
  kept: KeptUnit[];
}

// Apagar serve para a unidade criada por engano. A que já teve morador, reserva, veículo, vaga ou
// comunicado fica, com o motivo, porque o histórico dela não se apaga (ADR-0034).
@Injectable()
export class DeleteUnitsUseCase {
  constructor(
    @Inject(UNIT_REPOSITORY) private readonly units: UnitRepository,
    @Inject(UNIT_USAGE) private readonly usage: UnitUsage,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: DeleteUnitsCommand): Promise<DeleteUnitsResult> {
    const unitIds = [...new Set(command.unitIds)];
    if (unitIds.length === 0 || unitIds.length > MAX_UNITS_PER_BATCH) {
      throw new InvalidValueError('unitIds', `informe de 1 a ${MAX_UNITS_PER_BATCH} unidades`);
    }

    const result = await this.transaction.run(async () => {
      await this.units.lockStructure(command.condominiumId);
      const found = await this.units.findManyForCondominium(unitIds, command.condominiumId);
      // Unidade de outro condomínio responde como inexistente, e nada sai.
      if (found.length !== unitIds.length) {
        throw new UnitNotFoundError();
      }
      const reasons = await this.usage.reasonsFor(unitIds);
      const deleted = found.filter((unit) => !reasons.has(unit.id));
      const kept = found
        .filter((unit) => reasons.has(unit.id))
        .map((unit): KeptUnit => ({
          unitId: unit.id,
          identifier: unit.identifier,
          blockId: unit.blockId,
          reasons: reasons.get(unit.id) ?? [],
        }));
      await this.units.deleteMany(
        deleted.map((unit) => unit.id),
        command.condominiumId,
      );
      return { deleted, kept };
    });

    const now = this.clock.now();
    await this.events.publishAll(
      result.deleted.map(
        (unit) => new UnitDeleted(unit.id, unit.condominiumId, unit.identifier, unit.blockId, now),
      ),
    );
    return result;
  }
}
