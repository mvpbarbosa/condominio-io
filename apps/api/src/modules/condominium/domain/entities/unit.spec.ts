import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { Block } from './block';
import { Unit, UnitStatus, UnitType } from './unit';

describe('Block', () => {
  it('normaliza o nome', () => {
    expect(Block.create({ condominiumId: 'cond-1', name: '  Torre   A ' }).name).toBe('Torre A');
  });

  it('recusa nome vazio ou longo', () => {
    expect(() => Block.create({ condominiumId: 'cond-1', name: '   ' })).toThrow(InvalidValueError);
    expect(() => Block.create({ condominiumId: 'cond-1', name: 'T'.repeat(41) })).toThrow(
      InvalidValueError,
    );
  });

  it('renomeia', () => {
    const block = Block.create({ condominiumId: 'cond-1', name: 'Torre A' });

    block.rename('Torre B');

    expect(block.name).toBe('Torre B');
  });
});

describe('Unit', () => {
  it('nasce ativa, apartamento, com identificador em maiúsculas', () => {
    const unit = Unit.create({ condominiumId: 'cond-1', identifier: ' 101-a ' });

    expect(unit.identifier).toBe('101-A');
    expect(unit.type).toBe(UnitType.Apartment);
    expect(unit.status).toBe(UnitStatus.Active);
    expect(unit.isActive).toBe(true);
    expect(unit.blockId).toBeUndefined();
  });

  it('recusa identificador vazio ou longo', () => {
    expect(() => Unit.create({ condominiumId: 'cond-1', identifier: '  ' })).toThrow(
      InvalidValueError,
    );
    expect(() => Unit.create({ condominiumId: 'cond-1', identifier: '1'.repeat(21) })).toThrow(
      InvalidValueError,
    );
  });

  it('desativa e reativa', () => {
    const unit = Unit.create({ condominiumId: 'cond-1', identifier: '101' });

    unit.deactivate();
    expect(unit.status).toBe(UnitStatus.Inactive);

    unit.reactivate();
    expect(unit.isActive).toBe(true);
  });
});
