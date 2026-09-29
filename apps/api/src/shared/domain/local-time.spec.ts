import { describe, expect, it } from 'vitest';
import { InvalidValueError } from './domain-error';
import {
  addDays,
  assertDateOnly,
  localDateIn,
  localDateOnly,
  weekdayOf,
  zonedDateTimeToInstant,
} from './local-time';

describe('hora local', () => {
  it('converte hora de Brasília em instante UTC', () => {
    expect(zonedDateTimeToInstant('2026-10-10', 8 * 60, 'America/Sao_Paulo').toISOString()).toBe(
      '2026-10-10T11:00:00.000Z',
    );
  });

  it('aceita 24:00 como fim do dia local', () => {
    expect(zonedDateTimeToInstant('2026-10-10', 24 * 60, 'America/Sao_Paulo').toISOString()).toBe(
      '2026-10-11T03:00:00.000Z',
    );
  });

  it('acompanha a virada do horário de verão em fuso que ainda tem', () => {
    // Nova York sai do horário de verão em 01/11/2026: o offset passa de -4h para -5h.
    expect(zonedDateTimeToInstant('2026-10-31', 12 * 60, 'America/New_York').toISOString()).toBe(
      '2026-10-31T16:00:00.000Z',
    );
    expect(zonedDateTimeToInstant('2026-11-02', 12 * 60, 'America/New_York').toISOString()).toBe(
      '2026-11-02T17:00:00.000Z',
    );
  });

  it('calcula o "hoje" local, que à noite em Brasília ainda não virou', () => {
    const lateEvening = new Date('2026-09-30T01:30:00Z');

    expect(localDateIn('America/Sao_Paulo', lateEvening)).toBe('2026-09-29');
    expect(localDateIn('UTC', lateEvening)).toBe('2026-09-30');
    expect(localDateOnly('America/Sao_Paulo', lateEvening).toISOString()).toBe(
      '2026-09-29T00:00:00.000Z',
    );
  });

  it('dá o dia da semana com 0 = domingo e soma dias no calendário', () => {
    expect(weekdayOf('2026-10-11')).toBe(0);
    expect(weekdayOf('2026-10-10')).toBe(6);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('recusa data fora de YYYY-MM-DD', () => {
    expect(assertDateOnly('date', '2026-10-10')).toBe('2026-10-10');
    expect(() => assertDateOnly('date', '10/10/2026')).toThrow(InvalidValueError);
    expect(() => assertDateOnly('date', '2026-13-40')).toThrow(InvalidValueError);
  });
});
