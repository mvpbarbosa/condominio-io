import { Inject, Injectable } from '@nestjs/common';
import type { Block } from '../../domain/entities/block';
import { BLOCK_REPOSITORY, type BlockRepository } from '../ports/block.repository';

@Injectable()
export class ListBlocksUseCase {
  constructor(@Inject(BLOCK_REPOSITORY) private readonly blocks: BlockRepository) {}

  execute(condominiumId: string): Promise<Block[]> {
    return this.blocks.findByCondominium(condominiumId);
  }
}
