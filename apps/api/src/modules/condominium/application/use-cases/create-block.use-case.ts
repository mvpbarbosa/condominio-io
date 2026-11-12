import { Inject, Injectable } from '@nestjs/common';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import { Block } from '../../domain/entities/block';
import { BlockNameTakenError } from '../../domain/errors';
import { BLOCK_REPOSITORY, type BlockRepository } from '../ports/block.repository';
import { UNIT_REPOSITORY, type UnitRepository } from '../ports/unit.repository';

export interface CreateBlockCommand {
  condominiumId: string;
  name: string;
}

export interface CreatedBlock {
  block: Block;
  // Unidades sem bloco que passaram para este, quando ele é o primeiro do condomínio.
  adoptedUnits: number;
}

@Injectable()
export class CreateBlockUseCase {
  constructor(
    @Inject(BLOCK_REPOSITORY) private readonly blocks: BlockRepository,
    @Inject(UNIT_REPOSITORY) private readonly units: UnitRepository,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
  ) {}

  // O primeiro bloco recebe as unidades criadas antes dele, para nenhuma ficar sem bloco num
  // condomínio que passou a ter blocos; depois cada uma pode mudar de bloco (ADR-0029).
  async execute(command: CreateBlockCommand): Promise<CreatedBlock> {
    const block = Block.create({ condominiumId: command.condominiumId, name: command.name });
    return this.transaction.run(async () => {
      await this.units.lockStructure(command.condominiumId);
      if (await this.blocks.existsWithName(command.condominiumId, block.name)) {
        throw new BlockNameTakenError();
      }
      const first = (await this.blocks.countByCondominium(command.condominiumId)) === 0;
      await this.blocks.save(block);
      const adoptedUnits = first
        ? await this.units.assignUnitsWithoutBlock(command.condominiumId, block.id)
        : 0;
      return { block, adoptedUnits };
    });
  }
}
