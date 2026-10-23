import { beforeEach, describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { ImmediateTransactionRunner } from '../../../identity/application/use-cases/invitation.fixtures';
import { Block } from '../../domain/entities/block';
import { Unit } from '../../domain/entities/unit';
import {
  BlockNameTakenError,
  BlockNotFoundError,
  UnitBlockRequiredError,
  UnitIdentifierTakenError,
  UnitNotFoundError,
} from '../../domain/errors';
import { InMemoryBlockRepository, InMemoryUnitRepository } from './condominium.fixtures';
import { CreateBlockUseCase } from './create-block.use-case';
import { CreateUnitUseCase } from './create-unit.use-case';
import { CreateUnitsInBulkUseCase, MAX_UNITS_PER_BATCH } from './create-units-in-bulk.use-case';
import { ListUnitsUseCase } from './list-units.use-case';
import { MoveUnitUseCase } from './move-unit.use-case';

function blockIn(condominiumId: string, id: string, name: string): Block {
  return Block.create({ id, condominiumId, name });
}

function unitIn(condominiumId: string, id: string, identifier: string, blockId?: string): Unit {
  return Unit.create({ id, condominiumId, identifier, blockId });
}

describe('CreateBlockUseCase', () => {
  it('cria bloco com nome normalizado, sob a trava da estrutura', async () => {
    const blocks = new InMemoryBlockRepository();
    const units = new InMemoryUnitRepository();
    const transaction = new ImmediateTransactionRunner();

    const { block, adoptedUnits } = await new CreateBlockUseCase(
      blocks,
      units,
      transaction,
    ).execute({ condominiumId: 'cond-1', name: '  Torre  A ' });

    expect(block.name).toBe('Torre A');
    expect(adoptedUnits).toBe(0);
    expect(blocks.saved).toHaveLength(1);
    expect(units.locks).toEqual(['cond-1']);
    expect(transaction.calls).toBe(1);
  });

  it('o primeiro bloco recebe as unidades que estavam sem bloco, só deste condomínio', async () => {
    const blocks = new InMemoryBlockRepository();
    const units = new InMemoryUnitRepository([
      unitIn('cond-1', 'unit-1', '101'),
      unitIn('cond-1', 'unit-2', '102'),
      unitIn('cond-2', 'unit-3', '101'),
    ]);

    const { block, adoptedUnits } = await new CreateBlockUseCase(
      blocks,
      units,
      new ImmediateTransactionRunner(),
    ).execute({ condominiumId: 'cond-1', name: 'Torre A' });

    expect(adoptedUnits).toBe(2);
    expect(units.units.map((unit) => unit.blockId)).toEqual([block.id, block.id, undefined]);
  });

  it('o segundo bloco não leva unidade de ninguém', async () => {
    const blocks = new InMemoryBlockRepository([blockIn('cond-1', 'block-1', 'Torre A')]);
    const units = new InMemoryUnitRepository([unitIn('cond-1', 'unit-1', '101')]);

    const { adoptedUnits } = await new CreateBlockUseCase(
      blocks,
      units,
      new ImmediateTransactionRunner(),
    ).execute({ condominiumId: 'cond-1', name: 'Torre B' });

    expect(adoptedUnits).toBe(0);
    expect(units.units[0].blockId).toBeUndefined();
  });

  it('recusa nome repetido no condomínio', async () => {
    const blocks = new InMemoryBlockRepository([blockIn('cond-1', 'block-1', 'Torre A')]);

    await expect(
      new CreateBlockUseCase(
        blocks,
        new InMemoryUnitRepository(),
        new ImmediateTransactionRunner(),
      ).execute({ condominiumId: 'cond-1', name: 'Torre A' }),
    ).rejects.toBeInstanceOf(BlockNameTakenError);
  });

  it('aceita o mesmo nome em outro condomínio', async () => {
    const blocks = new InMemoryBlockRepository([blockIn('cond-2', 'block-2', 'Torre A')]);

    await expect(
      new CreateBlockUseCase(
        blocks,
        new InMemoryUnitRepository(),
        new ImmediateTransactionRunner(),
      ).execute({ condominiumId: 'cond-1', name: 'Torre A' }),
    ).resolves.toBeDefined();
  });
});

describe('CreateUnitUseCase', () => {
  let units: InMemoryUnitRepository;
  let blocks: InMemoryBlockRepository;
  let useCase: CreateUnitUseCase;

  beforeEach(() => {
    units = new InMemoryUnitRepository();
    blocks = new InMemoryBlockRepository([blockIn('cond-1', 'block-1', 'Torre A')]);
    useCase = new CreateUnitUseCase(units, blocks, new ImmediateTransactionRunner());
  });

  it('cria unidade sem bloco quando o condomínio não tem blocos', async () => {
    const withoutBlocks = new CreateUnitUseCase(
      units,
      new InMemoryBlockRepository(),
      new ImmediateTransactionRunner(),
    );

    const unit = await withoutBlocks.execute({ condominiumId: 'cond-1', identifier: '101' });

    expect(unit.identifier).toBe('101');
    expect(unit.blockId).toBeUndefined();
    expect(units.locks).toEqual(['cond-1']);
  });

  it('com bloco no condomínio, a unidade precisa de um', async () => {
    await expect(
      useCase.execute({ condominiumId: 'cond-1', identifier: '101' }),
    ).rejects.toBeInstanceOf(UnitBlockRequiredError);
    expect(units.saved).toHaveLength(0);
  });

  it('cria unidade no bloco informado', async () => {
    const unit = await useCase.execute({
      condominiumId: 'cond-1',
      identifier: '101',
      blockId: 'block-1',
    });

    expect(unit.blockId).toBe('block-1');
  });

  it('recusa bloco de outro condomínio, mesmo com id válido', async () => {
    const foreign = new CreateUnitUseCase(
      units,
      new InMemoryBlockRepository([blockIn('cond-2', 'block-9', 'Torre B')]),
      new ImmediateTransactionRunner(),
    );

    await expect(
      foreign.execute({ condominiumId: 'cond-1', identifier: '101', blockId: 'block-9' }),
    ).rejects.toBeInstanceOf(BlockNotFoundError);
  });

  it('recusa identificador repetido no mesmo bloco', async () => {
    await useCase.execute({ condominiumId: 'cond-1', identifier: '101', blockId: 'block-1' });

    await expect(
      useCase.execute({ condominiumId: 'cond-1', identifier: '101', blockId: 'block-1' }),
    ).rejects.toBeInstanceOf(UnitIdentifierTakenError);
  });

  it('recusa identificador repetido entre unidades sem bloco', async () => {
    const withoutBlocks = new CreateUnitUseCase(
      units,
      new InMemoryBlockRepository(),
      new ImmediateTransactionRunner(),
    );
    await withoutBlocks.execute({ condominiumId: 'cond-1', identifier: '101' });

    await expect(
      withoutBlocks.execute({ condominiumId: 'cond-1', identifier: '101' }),
    ).rejects.toBeInstanceOf(UnitIdentifierTakenError);
  });

  it('aceita o mesmo identificador em blocos diferentes', async () => {
    blocks = new InMemoryBlockRepository([
      blockIn('cond-1', 'block-1', 'Torre A'),
      blockIn('cond-1', 'block-2', 'Torre B'),
    ]);
    useCase = new CreateUnitUseCase(units, blocks, new ImmediateTransactionRunner());

    await useCase.execute({ condominiumId: 'cond-1', identifier: '101', blockId: 'block-1' });

    await expect(
      useCase.execute({ condominiumId: 'cond-1', identifier: '101', blockId: 'block-2' }),
    ).resolves.toBeDefined();
  });
});

describe('CreateUnitsInBulkUseCase', () => {
  const blocks = () =>
    new InMemoryBlockRepository([
      blockIn('cond-1', 'block-1', 'Torre A'),
      blockIn('cond-1', 'block-2', 'Torre B'),
    ]);

  it('repete a mesma lista em cada bloco, normalizada e sem repetir', async () => {
    const units = new InMemoryUnitRepository();

    const result = await new CreateUnitsInBulkUseCase(
      units,
      blocks(),
      new ImmediateTransactionRunner(),
    ).execute({
      condominiumId: 'cond-1',
      blockIds: ['block-1', 'block-2'],
      identifiers: ['101', ' 102 ', '101', 'a1'],
    });

    expect(result.created.map((unit) => `${unit.blockId}:${unit.identifier}`)).toEqual([
      'block-1:101',
      'block-1:102',
      'block-1:A1',
      'block-2:101',
      'block-2:102',
      'block-2:A1',
    ]);
    expect(result.skipped).toEqual([]);
    expect(units.locks).toEqual(['cond-1']);
  });

  it('pula o que já existe no bloco e cria o resto', async () => {
    const units = new InMemoryUnitRepository([unitIn('cond-1', 'unit-1', '101', 'block-1')]);

    const result = await new CreateUnitsInBulkUseCase(
      units,
      blocks(),
      new ImmediateTransactionRunner(),
    ).execute({ condominiumId: 'cond-1', blockIds: ['block-1'], identifiers: ['101', '102'] });

    expect(result.created.map((unit) => unit.identifier)).toEqual(['102']);
    expect(result.skipped).toEqual([{ blockId: 'block-1', identifier: '101' }]);
  });

  it('sem bloco só quando o condomínio não tem blocos', async () => {
    const units = new InMemoryUnitRepository();

    await expect(
      new CreateUnitsInBulkUseCase(units, blocks(), new ImmediateTransactionRunner()).execute({
        condominiumId: 'cond-1',
        blockIds: [],
        identifiers: ['101'],
      }),
    ).rejects.toBeInstanceOf(UnitBlockRequiredError);

    const result = await new CreateUnitsInBulkUseCase(
      units,
      new InMemoryBlockRepository(),
      new ImmediateTransactionRunner(),
    ).execute({ condominiumId: 'cond-1', blockIds: [], identifiers: ['1', '2'] });
    expect(result.created.map((unit) => unit.blockId)).toEqual([undefined, undefined]);
  });

  it('bloco de outro condomínio derruba o lote inteiro', async () => {
    const units = new InMemoryUnitRepository();

    await expect(
      new CreateUnitsInBulkUseCase(units, blocks(), new ImmediateTransactionRunner()).execute({
        condominiumId: 'cond-2',
        blockIds: ['block-1'],
        identifiers: ['101'],
      }),
    ).rejects.toBeInstanceOf(BlockNotFoundError);
    expect(units.saved).toHaveLength(0);
  });

  it(`aceita até ${MAX_UNITS_PER_BATCH} unidades por vez, somando os blocos`, async () => {
    const identifiers = Array.from({ length: MAX_UNITS_PER_BATCH / 2 + 1 }, (_, index) =>
      String(index + 1),
    );
    const useCase = new CreateUnitsInBulkUseCase(
      new InMemoryUnitRepository(),
      blocks(),
      new ImmediateTransactionRunner(),
    );

    await expect(
      useCase.execute({ condominiumId: 'cond-1', blockIds: ['block-1', 'block-2'], identifiers }),
    ).rejects.toBeInstanceOf(InvalidValueError);
    await expect(
      useCase.execute({ condominiumId: 'cond-1', blockIds: ['block-1'], identifiers }),
    ).resolves.toBeDefined();
  });
});

describe('MoveUnitUseCase', () => {
  const setup = () => {
    const units = new InMemoryUnitRepository([
      unitIn('cond-1', 'unit-1', '101'),
      unitIn('cond-1', 'unit-2', '101', 'block-2'),
    ]);
    const blocks = new InMemoryBlockRepository([
      blockIn('cond-1', 'block-1', 'Torre A'),
      blockIn('cond-1', 'block-2', 'Torre B'),
      blockIn('cond-2', 'block-9', 'Torre C'),
    ]);
    return { units, useCase: new MoveUnitUseCase(units, blocks, new ImmediateTransactionRunner()) };
  };

  it('passa a unidade para o bloco, mantendo o id', async () => {
    const { units, useCase } = setup();

    const moved = await useCase.execute({
      condominiumId: 'cond-1',
      unitId: 'unit-1',
      blockId: 'block-1',
    });

    expect(moved.id).toBe('unit-1');
    expect(moved.blockId).toBe('block-1');
    expect(units.locks).toEqual(['cond-1']);
  });

  it('recusa bloco que já tem o mesmo identificador', async () => {
    const { useCase } = setup();

    await expect(
      useCase.execute({ condominiumId: 'cond-1', unitId: 'unit-1', blockId: 'block-2' }),
    ).rejects.toBeInstanceOf(UnitIdentifierTakenError);
  });

  it('unidade ou bloco de outro condomínio responde como inexistente', async () => {
    const { useCase } = setup();

    await expect(
      useCase.execute({ condominiumId: 'cond-2', unitId: 'unit-1', blockId: 'block-9' }),
    ).rejects.toBeInstanceOf(UnitNotFoundError);
    await expect(
      useCase.execute({ condominiumId: 'cond-1', unitId: 'unit-1', blockId: 'block-9' }),
    ).rejects.toBeInstanceOf(BlockNotFoundError);
  });
});

describe('ListUnitsUseCase', () => {
  it('pagina e filtra por bloco', async () => {
    const units = new InMemoryUnitRepository([
      Unit.create({ id: 'unit-1', condominiumId: 'cond-1', identifier: '101', blockId: 'block-1' }),
      Unit.create({ id: 'unit-2', condominiumId: 'cond-1', identifier: '102', blockId: 'block-1' }),
      Unit.create({ id: 'unit-3', condominiumId: 'cond-1', identifier: '201', blockId: 'block-2' }),
      Unit.create({ id: 'unit-4', condominiumId: 'cond-2', identifier: '301' }),
    ]);
    const useCase = new ListUnitsUseCase(units);

    const firstPage = await useCase.execute({ condominiumId: 'cond-1' }, { page: 1, limit: 2 });
    expect(firstPage.data).toHaveLength(2);
    expect(firstPage.meta).toEqual({ page: 1, limit: 2, total: 3 });

    const byBlock = await useCase.execute(
      { condominiumId: 'cond-1', blockId: 'block-2' },
      { page: 1, limit: 20 },
    );
    expect(byBlock.data.map((unit) => unit.id)).toEqual(['unit-3']);
  });
});
