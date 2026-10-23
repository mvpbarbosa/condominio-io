import { Inject, Injectable } from '@nestjs/common';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import type { Unit } from '../../domain/entities/unit';
import { UnitIdentifierTakenError, UnitNotFoundError } from '../../domain/errors';
import { BLOCK_REPOSITORY, type BlockRepository } from '../ports/block.repository';
import { UNIT_REPOSITORY, type UnitRepository } from '../ports/unit.repository';
import { assertBlockChoice } from './block-choice';

export interface MoveUnitCommand {
  condominiumId: string;
  unitId: string;
  blockId: string;
}

// Troca o bloco sem trocar a unidade: moradores, vagas, veículos e reservas continuam ligados a ela.
@Injectable()
export class MoveUnitUseCase {
  constructor(
    @Inject(UNIT_REPOSITORY) private readonly units: UnitRepository,
    @Inject(BLOCK_REPOSITORY) private readonly blocks: BlockRepository,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
  ) {}

  execute(command: MoveUnitCommand): Promise<Unit> {
    return this.transaction.run(async () => {
      await this.units.lockStructure(command.condominiumId);
      const unit = await this.units.findByIdForCondominium(command.unitId, command.condominiumId);
      if (!unit) {
        throw new UnitNotFoundError();
      }
      if (unit.blockId === command.blockId) return unit;

      await assertBlockChoice(this.blocks, command.condominiumId, command.blockId);
      if (
        await this.units.existsWithIdentifier(
          command.condominiumId,
          command.blockId,
          unit.identifier,
        )
      ) {
        throw new UnitIdentifierTakenError();
      }
      unit.moveTo(command.blockId);
      await this.units.save(unit);
      return unit;
    });
  }
}
