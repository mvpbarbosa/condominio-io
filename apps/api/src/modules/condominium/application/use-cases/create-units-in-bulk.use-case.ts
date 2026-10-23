import { Inject, Injectable } from '@nestjs/common';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { normalizeUnitIdentifier, Unit, type UnitType } from '../../domain/entities/unit';
import { BLOCK_REPOSITORY, type BlockRepository } from '../ports/block.repository';
import { UNIT_REPOSITORY, type UnitRepository } from '../ports/unit.repository';
import { assertBlockChoice } from './block-choice';

export const MAX_UNITS_PER_BATCH = 1000;

export interface CreateUnitsInBulkCommand {
  condominiumId: string;
  // Cada bloco recebe a mesma lista; vazio cria sem bloco, o que só vale sem bloco no condomínio.
  blockIds: string[];
  identifiers: string[];
  type?: UnitType;
}

export interface SkippedUnit {
  blockId?: string;
  identifier: string;
}

export interface BulkUnitsResult {
  created: Unit[];
  skipped: SkippedUnit[];
}

// Gera a estrutura de uma vez: andares x unidades, ou o padrão de um bloco copiado para outros.
// A unidade que já existe no bloco é pulada em vez de recusar tudo, para dar para completar um
// bloco começado; o resto entra numa transação só.
@Injectable()
export class CreateUnitsInBulkUseCase {
  constructor(
    @Inject(UNIT_REPOSITORY) private readonly units: UnitRepository,
    @Inject(BLOCK_REPOSITORY) private readonly blocks: BlockRepository,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
  ) {}

  async execute(command: CreateUnitsInBulkCommand): Promise<BulkUnitsResult> {
    const identifiers = [...new Set(command.identifiers.map(normalizeUnitIdentifier))];
    const targets = command.blockIds.length > 0 ? [...new Set(command.blockIds)] : [undefined];
    if (identifiers.length === 0) {
      throw new InvalidValueError('identifiers', 'nenhuma unidade informada');
    }
    if (identifiers.length * targets.length > MAX_UNITS_PER_BATCH) {
      throw new InvalidValueError(
        'identifiers',
        `no máximo ${MAX_UNITS_PER_BATCH} unidades por vez`,
      );
    }

    return this.transaction.run(async () => {
      await this.units.lockStructure(command.condominiumId);
      const created: Unit[] = [];
      const skipped: SkippedUnit[] = [];
      for (const blockId of targets) {
        await assertBlockChoice(this.blocks, command.condominiumId, blockId);
        const existing = new Set(
          await this.units.findIdentifiers(command.condominiumId, blockId, identifiers),
        );
        for (const identifier of identifiers) {
          if (existing.has(identifier)) {
            skipped.push({ blockId, identifier });
            continue;
          }
          created.push(
            Unit.create({
              condominiumId: command.condominiumId,
              blockId,
              identifier,
              type: command.type,
            }),
          );
        }
      }
      await this.units.saveMany(created);
      return { created, skipped };
    });
  }
}
