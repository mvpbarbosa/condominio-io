import { describe, expect, it } from 'vitest';
import { PersonUnit, RelationType } from '../entities/person-unit';
import { PersonUnitConflictError, PersonUnitDuplicatedError } from '../errors';
import { personHasActiveResidency } from '../specifications/person-has-active-residency.specification';
import { assertPersonUnitConcurrency } from './person-unit-concurrency.policy';

const ON = new Date('2026-10-10T00:00:00Z');

function existing(unitId: string, relationType: RelationType, endDate?: string): PersonUnit {
  const link = PersonUnit.link({
    personId: 'person-1',
    unitId,
    relationType,
    startDate: new Date('2026-01-01T00:00:00Z'),
  });
  if (endDate) link.end(new Date(`${endDate}T00:00:00Z`));
  return link;
}

function check(existingLinks: PersonUnit[], unitId: string, relationType: RelationType): void {
  assertPersonUnitConcurrency({ existingLinks, unitId, relationType, on: ON });
}

describe('RN-008: ocupação simultânea', () => {
  it('recusa morar em uma segunda unidade', () => {
    expect(() =>
      check([existing('unit-1', RelationType.Resident)], 'unit-2', RelationType.Resident),
    ).toThrow(PersonUnitConflictError);
  });

  it('trata inquilino e dependente como ocupação', () => {
    expect(() =>
      check([existing('unit-1', RelationType.Tenant)], 'unit-2', RelationType.Dependent),
    ).toThrow(PersonUnitConflictError);
  });

  it('permite ser proprietário de várias unidades', () => {
    expect(() =>
      check(
        [existing('unit-1', RelationType.Owner), existing('unit-2', RelationType.Owner)],
        'unit-3',
        RelationType.Owner,
      ),
    ).not.toThrow();
  });

  it('permite proprietário de uma unidade morar em outra', () => {
    expect(() =>
      check([existing('unit-1', RelationType.Owner)], 'unit-2', RelationType.Resident),
    ).not.toThrow();
  });

  it('permite ser proprietário e morador da mesma unidade', () => {
    expect(() =>
      check([existing('unit-1', RelationType.Owner)], 'unit-1', RelationType.Resident),
    ).not.toThrow();
  });

  it('libera nova ocupação depois que a anterior foi encerrada', () => {
    expect(() =>
      check(
        [existing('unit-1', RelationType.Resident, '2026-10-01')],
        'unit-2',
        RelationType.Resident,
      ),
    ).not.toThrow();
  });

  it('recusa repetir o mesmo vínculo ativo', () => {
    expect(() =>
      check([existing('unit-1', RelationType.Owner)], 'unit-1', RelationType.Owner),
    ).toThrow(PersonUnitDuplicatedError);
  });
});

describe('personHasActiveResidency', () => {
  it('considera apenas ocupação ativa na data', () => {
    expect(personHasActiveResidency([existing('unit-1', RelationType.Owner)], ON)).toBe(false);
    expect(personHasActiveResidency([existing('unit-1', RelationType.Resident)], ON)).toBe(true);
    expect(
      personHasActiveResidency([existing('unit-1', RelationType.Resident, '2026-10-01')], ON),
    ).toBe(false);
  });
});
