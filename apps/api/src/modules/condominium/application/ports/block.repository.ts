import type { Block } from '../../domain/entities/block';

export const BLOCK_REPOSITORY = Symbol('BlockRepository');

export interface BlockRepository {
  findByIdForCondominium(id: string, condominiumId: string): Promise<Block | null>;
  findByCondominium(condominiumId: string): Promise<Block[]>;
  countByCondominium(condominiumId: string): Promise<number>;
  existsWithName(condominiumId: string, name: string): Promise<boolean>;
  save(block: Block): Promise<void>;
}
