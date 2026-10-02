import { Inject, Injectable } from '@nestjs/common';
import { Unit, type UnitType } from '../../domain/entities/unit';
import { BlockNotFoundError, UnitIdentifierTakenError } from '../../domain/errors';
import { BLOCK_REPOSITORY, type BlockRepository } from '../ports/block.repository';
import { UNIT_REPOSITORY, type UnitRepository } from '../ports/unit.repository';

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
  ) {}

  async execute(command: CreateUnitCommand): Promise<Unit> {
    // Bloco de outro condomínio não pode ser referenciado, mesmo com id válido.
    if (command.blockId) {
      const block = await this.blocks.findByIdForCondominium(
        command.blockId,
        command.condominiumId,
      );
      if (!block) {
        throw new BlockNotFoundError();
      }
    }

    const unit = Unit.create({
      condominiumId: command.condominiumId,
      blockId: command.blockId,
      identifier: command.identifier,
      type: command.type,
    });

    if (
      await this.units.existsWithIdentifier(command.condominiumId, command.blockId, unit.identifier)
    ) {
      throw new UnitIdentifierTakenError();
    }

    await this.units.save(unit);
    return unit;
  }
}
