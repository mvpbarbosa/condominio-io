import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { PersonUnitAlreadyEndedError } from '../errors';
import { PersonUnit, RelationType } from './person-unit';

function link(relationType = RelationType.Resident, startDate = '2026-10-01'): PersonUnit {
  return PersonUnit.link({
    personId: 'person-1',
    unitId: 'unit-1',
    relationType,
    startDate: new Date(`${startDate}T15:30:00Z`),
  });
}

describe('PersonUnit', () => {
  it('guarda só a data do início, sem hora', () => {
    expect(link().startDate.toISOString()).toBe('2026-10-01T00:00:00.000Z');
  });

  it('fica ativo do início até a data de encerramento, exclusiva', () => {
    const personUnit = link();
    personUnit.end(new Date('2026-10-31T00:00:00Z'));

    expect(personUnit.isActiveOn(new Date('2026-09-30T00:00:00Z'))).toBe(false);
    expect(personUnit.isActiveOn(new Date('2026-10-01T00:00:00Z'))).toBe(true);
    expect(personUnit.isActiveOn(new Date('2026-10-30T23:59:00Z'))).toBe(true);
    expect(personUnit.isActiveOn(new Date('2026-10-31T00:00:00Z'))).toBe(false);
  });

  it('encerra uma vez só, preservando o registro', () => {
    const personUnit = link();
    personUnit.end(new Date('2026-10-31T00:00:00Z'));

    expect(personUnit.endDate?.toISOString()).toBe('2026-10-31T00:00:00.000Z');
    expect(() => personUnit.end(new Date('2026-11-30T00:00:00Z'))).toThrow(
      PersonUnitAlreadyEndedError,
    );
  });

  it('recusa encerramento antes do início', () => {
    expect(() => link().end(new Date('2026-09-15T00:00:00Z'))).toThrow(InvalidValueError);
  });

  it('distingue ocupação de propriedade', () => {
    expect(link(RelationType.Resident).isOccupancy).toBe(true);
    expect(link(RelationType.Tenant).isOccupancy).toBe(true);
    expect(link(RelationType.Dependent).isOccupancy).toBe(true);
    expect(link(RelationType.Owner).isOccupancy).toBe(false);
  });
});
