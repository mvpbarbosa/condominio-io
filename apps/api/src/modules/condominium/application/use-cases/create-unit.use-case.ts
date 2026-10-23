import { Inject, Injectable } from '@nestjs/common';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import { Unit, type UnitType } from '../../domain/entities/unit';
import { UnitIdentifierTakenError } from '../../domain/errors';
import { BLOCK_REPOSITORY, type BlockRepository } from '../ports/block.repository';
import { UNIT_REPOSITORY, type UnitRepository } from '../ports/unit.repository';
import { assertBlockChoice } from './block-choice';

export interface CreateUnitCommand {
  condominiumId: string;
  identifier: string;
  blockId?: string;
  type?: UnitType;
}

@Injectable()
export class CreateUnitUseCase {
  constructor(
    @Inject(UNIT_REPOSITORY) private readonly units: UnitRepository,
    @Inject(BLOCK_REPOSITORY) private readonly blocks: BlockRepository,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
  ) {}

  async execute(command: CreateUnitCommand): Promise<Unit> {
    const unit = Unit.create({
      condominiumId: command.condominiumId,
      blockId: command.blockId,
      identifier: command.identifier,
      type: command.type,
    });

    // A trava impede a unidade sem bloco de nascer junto com o primeiro bloco do condomínio.
    return this.transaction.run(async () => {
      await this.units.lockStructure(command.condominiumId);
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
      await this.units.save(unit);
      return unit;
    });
  }
}
