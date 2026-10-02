import { beforeEach, describe, expect, it } from 'vitest';
import { Block } from '../../domain/entities/block';
import { Unit } from '../../domain/entities/unit';
import {
  BlockNameTakenError,
  BlockNotFoundError,
  UnitIdentifierTakenError,
} from '../../domain/errors';
import { InMemoryBlockRepository, InMemoryUnitRepository } from './condominium.fixtures';
import { CreateBlockUseCase } from './create-block.use-case';
import { CreateUnitUseCase } from './create-unit.use-case';
import { ListUnitsUseCase } from './list-units.use-case';

function blockIn(condominiumId: string, id: string, name: string): Block {
  return Block.create({ id, condominiumId, name });
}

describe('CreateBlockUseCase', () => {
  it('cria bloco com nome normalizado', async () => {
    const blocks = new InMemoryBlockRepository();

    const block = await new CreateBlockUseCase(blocks).execute({
      condominiumId: 'cond-1',
      name: '  Torre  A ',
    });

    expect(block.name).toBe('Torre A');
    expect(blocks.saved).toHaveLength(1);
  });

  it('recusa nome repetido no condomínio', async () => {
    const blocks = new InMemoryBlockRepository([blockIn('cond-1', 'block-1', 'Torre A')]);

    await expect(
      new CreateBlockUseCase(blocks).execute({ condominiumId: 'cond-1', name: 'Torre A' }),
    ).rejects.toBeInstanceOf(BlockNameTakenError);
  });

  it('aceita o mesmo nome em outro condomínio', async () => {
    const blocks = new InMemoryBlockRepository([blockIn('cond-2', 'block-2', 'Torre A')]);

    await expect(
      new CreateBlockUseCase(blocks).execute({ condominiumId: 'cond-1', name: 'Torre A' }),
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
    useCase = new CreateUnitUseCase(units, blocks);
  });

  it('cria unidade sem bloco', async () => {
    const unit = await useCase.execute({ condominiumId: 'cond-1', identifier: '101' });

    expect(unit.identifier).toBe('101');
    expect(unit.blockId).toBeUndefined();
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
    await useCase.execute({ condominiumId: 'cond-1', identifier: '101' });

    await expect(
      useCase.execute({ condominiumId: 'cond-1', identifier: '101' }),
    ).rejects.toBeInstanceOf(UnitIdentifierTakenError);
  });

  it('aceita o mesmo identificador em blocos diferentes', async () => {
    blocks = new InMemoryBlockRepository([
      blockIn('cond-1', 'block-1', 'Torre A'),
      blockIn('cond-1', 'block-2', 'Torre B'),
    ]);
    useCase = new CreateUnitUseCase(units, blocks);

    await useCase.execute({ condominiumId: 'cond-1', identifier: '101', blockId: 'block-1' });

    await expect(
      useCase.execute({ condominiumId: 'cond-1', identifier: '101', blockId: 'block-2' }),
    ).resolves.toBeDefined();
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
