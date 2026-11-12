import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { FixedClock } from '../../../identity/application/use-cases/identity.fixtures';
import {
  ImmediateTransactionRunner,
  RecordingEventPublisher,
} from '../../../identity/application/use-cases/invitation.fixtures';
import { Unit } from '../../domain/entities/unit';
import { UnitNotFoundError } from '../../domain/errors';
import { type UnitUsage, UnitUsageReason } from '../ports/unit-usage';
import { InMemoryUnitRepository } from './condominium.fixtures';
import { DeleteUnitsUseCase } from './delete-units.use-case';

const NOW = new Date('2026-11-12T12:00:00Z');

class FakeUnitUsage implements UnitUsage {
  constructor(private readonly used: Record<string, UnitUsageReason[]> = {}) {}

  reasonsFor(unitIds: string[]): Promise<Map<string, UnitUsageReason[]>> {
    return Promise.resolve(
      new Map(Object.entries(this.used).filter(([unitId]) => unitIds.includes(unitId))),
    );
  }
}

function setup(used: Record<string, UnitUsageReason[]> = {}) {
  const units = new InMemoryUnitRepository([
    Unit.create({ id: 'unit-1', condominiumId: 'cond-1', identifier: '101', blockId: 'block-1' }),
    Unit.create({ id: 'unit-2', condominiumId: 'cond-1', identifier: '102', blockId: 'block-1' }),
    Unit.create({ id: 'unit-9', condominiumId: 'cond-2', identifier: '101' }),
  ]);
  const events = new RecordingEventPublisher();
  const transaction = new ImmediateTransactionRunner();
  const useCase = new DeleteUnitsUseCase(
    units,
    new FakeUnitUsage(used),
    transaction,
    events,
    new FixedClock(NOW),
  );
  return { units, events, transaction, useCase };
}

describe('DeleteUnitsUseCase', () => {
  it('apaga a unidade sem histórico, sob a trava da estrutura, e avisa a auditoria', async () => {
    const context = setup();

    const result = await context.useCase.execute({
      condominiumId: 'cond-1',
      unitIds: ['unit-1', 'unit-1'],
    });

    expect(result.deleted.map((unit) => unit.id)).toEqual(['unit-1']);
    expect(result.kept).toEqual([]);
    expect(context.units.units.map((unit) => unit.id)).toEqual(['unit-2', 'unit-9']);
    expect(context.units.locks).toEqual(['cond-1']);
    expect(context.transaction.calls).toBe(1);
    expect(context.events.published).toMatchObject([
      { name: 'condominium.unit.deleted', unitId: 'unit-1', identifier: '101', blockId: 'block-1' },
    ]);
  });

  it('a unidade com histórico fica, com os motivos, e só as outras saem', async () => {
    const context = setup({
      'unit-2': [UnitUsageReason.Residents, UnitUsageReason.Reservations],
    });

    const result = await context.useCase.execute({
      condominiumId: 'cond-1',
      unitIds: ['unit-1', 'unit-2'],
    });

    expect(result.deleted.map((unit) => unit.id)).toEqual(['unit-1']);
    expect(result.kept).toEqual([
      {
        unitId: 'unit-2',
        identifier: '102',
        blockId: 'block-1',
        reasons: [UnitUsageReason.Residents, UnitUsageReason.Reservations],
      },
    ]);
    expect(context.units.units.map((unit) => unit.id)).toContain('unit-2');
    expect(context.events.published).toHaveLength(1);
  });

  it('unidade de outro condomínio responde como inexistente, e nada sai', async () => {
    const context = setup();

    await expect(
      context.useCase.execute({ condominiumId: 'cond-1', unitIds: ['unit-1', 'unit-9'] }),
    ).rejects.toBeInstanceOf(UnitNotFoundError);
    expect(context.units.units).toHaveLength(3);
    expect(context.events.published).toHaveLength(0);
  });

  it('pede de 1 a 1000 unidades', async () => {
    const context = setup();

    await expect(
      context.useCase.execute({ condominiumId: 'cond-1', unitIds: [] }),
    ).rejects.toBeInstanceOf(InvalidValueError);
  });
});
