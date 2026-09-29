import { Inject, Injectable } from '@nestjs/common';
import { Block } from '../../domain/entities/block';
import { BlockNameTakenError } from '../../domain/errors';
import { BLOCK_REPOSITORY, type BlockRepository } from '../ports/block.repository';

export interface CreateBlockCommand {
  condominiumId: string;
  name: string;
}

@Injectable()
export class CreateBlockUseCase {
  constructor(@Inject(BLOCK_REPOSITORY) private readonly blocks: BlockRepository) {}

  async execute(command: CreateBlockCommand): Promise<Block> {
    const block = Block.create({ condominiumId: command.condominiumId, name: command.name });
    if (await this.blocks.existsWithName(command.condominiumId, block.name)) {
      throw new BlockNameTakenError();
    }

    await this.blocks.save(block);
    return block;
  }
}
