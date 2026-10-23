import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../domain-error';
import { DateRange } from './date-range';
import { TimeRange } from './time-range';
import { DEFAULT_TIME_ZONE, TimeZone } from './time-zone';

function range(start: string, end: string): DateRange {
  return DateRange.create(new Date(`2026-10-10T${start}:00Z`), new Date(`2026-10-10T${end}:00Z`));
}

describe('TimeZone', () => {
  it('aceita fuso IANA e usa São Paulo como padrão', () => {
    expect(TimeZone.create().name).toBe(DEFAULT_TIME_ZONE);
    expect(TimeZone.create('America/Manaus').name).toBe('America/Manaus');
  });

  it('recusa fuso desconhecido', () => {
    expect(() => TimeZone.create('America/Atlantida')).toThrow(InvalidValueError);
    expect(() => TimeZone.create('')).toThrow(InvalidValueError);
  });
});

describe('DateRange', () => {
  it('recusa fim igual ou anterior ao início', () => {
    expect(() => range('10:00', '10:00')).toThrow(InvalidValueError);
    expect(() => range('11:00', '10:00')).toThrow(InvalidValueError);
  });

  it('é semiaberto: intervalos encostados não se sobrepõem', () => {
    expect(range('10:00', '12:00').overlaps(range('12:00', '14:00'))).toBe(false);
    expect(range('10:00', '12:00').overlaps(range('11:59', '14:00'))).toBe(true);
  });

  it('sabe se contém outro intervalo e a própria duração', () => {
    expect(range('08:00', '22:00').contains(range('10:00', '12:00'))).toBe(true);
    expect(range('08:00', '22:00').contains(range('21:00', '23:00'))).toBe(false);
    expect(range('10:00', '12:30').durationMinutes).toBe(150);
  });

  it('subtrai trechos ocupados, inclusive sobrepostos e nas bordas', () => {
    const free = range('08:00', '22:00').subtract([
      range('07:00', '09:00'),
      range('12:00', '14:00'),
      range('13:00', '15:00'),
      range('21:00', '23:00'),
    ]);

    expect(free.map((item) => [item.startAt.toISOString(), item.endAt.toISOString()])).toEqual([
      ['2026-10-10T09:00:00.000Z', '2026-10-10T12:00:00.000Z'],
      ['2026-10-10T15:00:00.000Z', '2026-10-10T21:00:00.000Z'],
    ]);
  });

  it('devolve vazio quando o ocupado cobre tudo', () => {
    expect(range('10:00', '12:00').subtract([range('09:00', '13:00')])).toEqual([]);
  });
});

describe('TimeRange', () => {
  it('guarda minutos do dia e formata de volta', () => {
    const hours = TimeRange.create('08:30', '24:00');

    expect(hours.startMinutes).toBe(510);
    expect(hours.endTime).toBe('24:00');
    expect(hours.startTime).toBe('08:30');
  });

  it('recusa formato inválido, além de 24:00, início às 24:00 e fim igual ao início', () => {
    expect(() => TimeRange.create('8:00', '10:00')).toThrow(InvalidValueError);
    expect(() => TimeRange.create('08:00', '24:30')).toThrow(InvalidValueError);
    expect(() => TimeRange.create('24:00', '02:00')).toThrow(InvalidValueError);
    expect(() => TimeRange.create('10:00', '10:00')).toThrow(InvalidValueError);
  });

  it('fim antes do início termina no dia seguinte, e 00:00 no fim é a meia-noite do dia', () => {
    const night = TimeRange.create('12:00', '02:00');

    expect(night.crossesMidnight).toBe(true);
    expect(night.endMinutes).toBe(26 * 60);
    expect(night.durationMinutes).toBe(14 * 60);
    expect(night.endTime).toBe('02:00');

    const untilMidnight = TimeRange.create('18:00', '00:00');
    expect(untilMidnight.crossesMidnight).toBe(false);
    expect(untilMidnight.endTime).toBe('24:00');
  });

  it('detecta sobreposição entre faixas do mesmo dia', () => {
    expect(TimeRange.create('08:00', '12:00').overlaps(TimeRange.create('11:00', '13:00'))).toBe(
      true,
    );
    expect(TimeRange.create('08:00', '12:00').overlaps(TimeRange.create('12:00', '13:00'))).toBe(
      false,
    );
  });
});
