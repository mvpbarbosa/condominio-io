import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { SpaceInactiveError } from '../errors';
import type { SpaceRules } from '../value-objects/space-rules';
import { Space, SpaceStatus } from './space';

const TZ = 'America/Sao_Paulo';
const NOW = new Date('2026-10-01T12:00:00Z');
// 10/10/2026 é sábado (weekday 6).
const SATURDAY = '2026-10-10';

export const RULES: SpaceRules = {
  capacity: 40,
  guestLimit: 30,
  approvalRequired: false,
  reservationDuration: 240,
  minimumAdvance: 60,
  maximumAdvance: 60 * 24 * 60,
  cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 1440 },
};

function hall(): Space {
  const space = Space.create({
    condominiumId: 'cond-1',
    name: '  Salão   de Festas ',
    type: 'Party_Hall',
    rules: RULES,
    now: NOW,
  });
  space.replaceSchedule([
    { weekday: 6, startTime: '10:00', endTime: '14:00' },
    { weekday: 6, startTime: '16:00', endTime: '22:00' },
    { weekday: 0, startTime: '10:00', endTime: '18:00' },
  ]);
  return space;
}

function iso(ranges: DateRange[]): string[][] {
  return ranges.map((range) => [range.startAt.toISOString(), range.endAt.toISOString()]);
}

describe('Space', () => {
  it('nasce ativo, com nome normalizado e tipo livre em minúsculas', () => {
    const space = hall();

    expect(space.name).toBe('Salão de Festas');
    expect(space.type).toBe('party_hall');
    expect(space.status).toBe(SpaceStatus.Active);
  });

  it('valida as regras configuráveis (RN-033)', () => {
    const create = (rules: Partial<SpaceRules>) =>
      Space.create({
        condominiumId: 'cond-1',
        name: 'Quadra',
        type: 'court',
        rules: { ...RULES, ...rules },
      });

    expect(() => create({ capacity: 0 })).toThrow(InvalidValueError);
    expect(() => create({ guestLimit: 41 })).toThrow(InvalidValueError);
    expect(() => create({ reservationDuration: 10 })).toThrow(InvalidValueError);
    expect(() => create({ minimumAdvance: 120, maximumAdvance: 60 })).toThrow(InvalidValueError);
    expect(() => create({ reservationLimit: 0 })).toThrow(InvalidValueError);
    expect(() => create({ fee: '10,50' })).toThrow(InvalidValueError);
    expect(create({ fee: '150.00' }).rules.fee).toBe('150.00');
  });

  it('atualiza parcialmente as regras mantendo a validação do conjunto', () => {
    const space = hall();

    space.update({ rules: { approvalRequired: true } });
    expect(space.rules.approvalRequired).toBe(true);
    expect(space.rules.capacity).toBe(40);

    expect(() => space.update({ rules: { guestLimit: 50 } })).toThrow(InvalidValueError);
  });

  it('null tira o limite e a taxa, e campo ausente mantém a regra', () => {
    const space = hall();
    space.update({ rules: { reservationLimit: 2, fee: '150.00' } });

    space.update({ rules: { approvalRequired: true } });
    expect(space.rules.reservationLimit).toBe(2);
    expect(space.rules.fee).toBe('150.00');

    space.update({ rules: { reservationLimit: null, fee: null } });
    expect(space.rules.reservationLimit).toBeUndefined();
    expect(space.rules.fee).toBeUndefined();
    expect(space.rules.approvalRequired).toBe(true);
  });

  it('recusa faixas sobrepostas no mesmo dia e dia da semana inválido', () => {
    const space = hall();

    expect(() =>
      space.replaceSchedule([
        { weekday: 1, startTime: '08:00', endTime: '12:00' },
        { weekday: 1, startTime: '11:00', endTime: '15:00' },
      ]),
    ).toThrow(InvalidValueError);
    expect(() =>
      space.replaceSchedule([{ weekday: 7, startTime: '08:00', endTime: '12:00' }]),
    ).toThrow(InvalidValueError);
  });

  it('abre as janelas do dia na hora local do condomínio (RN-034)', () => {
    expect(iso(hall().openWindowsOn(SATURDAY, TZ))).toEqual([
      ['2026-10-10T13:00:00.000Z', '2026-10-10T17:00:00.000Z'],
      ['2026-10-10T19:00:00.000Z', '2026-10-11T01:00:00.000Z'],
    ]);
    expect(hall().openWindowsOn('2026-10-12', TZ)).toEqual([]);
  });

  it('exceção fecha o dia ou troca o horário daquele dia (RN-035)', () => {
    const closed = hall();
    closed.setException({ date: SATURDAY, isClosed: true });
    expect(closed.openWindowsOn(SATURDAY, TZ)).toEqual([]);

    const special = hall();
    special.setException({ date: SATURDAY, isClosed: false, startTime: '09:00', endTime: '12:00' });
    expect(iso(special.openWindowsOn(SATURDAY, TZ))).toEqual([
      ['2026-10-10T12:00:00.000Z', '2026-10-10T15:00:00.000Z'],
    ]);

    special.setException({ date: SATURDAY, isClosed: true });
    expect(special.exceptions).toHaveLength(1);
  });

  it('exceção aberta exige horário', () => {
    expect(() => hall().setException({ date: SATURDAY, isClosed: false })).toThrow(
      InvalidValueError,
    );
  });

  it('bloqueio tira o trecho das janelas (RN-036) e precisa terminar no futuro', () => {
    const space = hall();
    space.block({
      startAt: new Date('2026-10-10T14:00:00Z'),
      endAt: new Date('2026-10-10T20:00:00Z'),
      reason: 'Manutenção elétrica',
      createdBy: 'user-1',
      now: NOW,
    });

    expect(iso(space.openWindowsOn(SATURDAY, TZ))).toEqual([
      ['2026-10-10T13:00:00.000Z', '2026-10-10T14:00:00.000Z'],
      ['2026-10-10T20:00:00.000Z', '2026-10-11T01:00:00.000Z'],
    ]);
    expect(() =>
      space.block({
        startAt: new Date('2026-09-01T10:00:00Z'),
        endAt: new Date('2026-09-01T12:00:00Z'),
        reason: 'No passado',
        createdBy: 'user-1',
        now: NOW,
      }),
    ).toThrow(InvalidValueError);
  });

  it('diz se um período cabe inteiro numa janela aberta', () => {
    const space = hall();
    const within = DateRange.create(
      new Date('2026-10-10T19:00:00Z'),
      new Date('2026-10-10T23:00:00Z'),
    );
    const crossesGap = DateRange.create(
      new Date('2026-10-10T16:00:00Z'),
      new Date('2026-10-10T20:00:00Z'),
    );

    expect(space.isOpenFor(within, TZ)).toBe(true);
    expect(space.isOpenFor(crossesGap, TZ)).toBe(false);
  });

  it('espaço inativo não abre e recusa uso', () => {
    const space = hall();
    space.deactivate();

    expect(space.openWindowsOn(SATURDAY, TZ)).toEqual([]);
    expect(space.slotsOn(SATURDAY, TZ)).toEqual([]);
    expect(() => space.assertActive()).toThrow(SpaceInactiveError);
  });

  it('monta a grade de horários a partir da abertura, na duração da reserva', () => {
    // Duração de 4h: 10h às 14h cabe inteira; 16h às 22h comporta só 16h às 20h.
    expect(iso(hall().slotsOn(SATURDAY, TZ))).toEqual([
      ['2026-10-10T13:00:00.000Z', '2026-10-10T17:00:00.000Z'],
      ['2026-10-10T19:00:00.000Z', '2026-10-10T23:00:00.000Z'],
    ]);
  });

  it('bloqueio tira horários da grade sem deslocar os demais', () => {
    const space = Space.create({
      condominiumId: 'cond-1',
      name: 'Quadra',
      type: 'court',
      rules: { ...RULES, reservationDuration: 60, guestLimit: 10, capacity: 10 },
      now: NOW,
    });
    space.replaceSchedule([{ weekday: 6, startTime: '10:00', endTime: '14:00' }]);
    space.block({
      startAt: new Date('2026-10-10T13:30:00Z'),
      endAt: new Date('2026-10-10T14:30:00Z'),
      reason: 'Pintura',
      createdBy: 'user-1',
      now: NOW,
    });

    // Grade 10h, 11h, 12h e 13h de Brasília; o bloqueio das 10h30 às 11h30 derruba 10h e 11h.
    expect(space.slotsOn(SATURDAY, TZ).map((slot) => slot.startAt.toISOString())).toEqual([
      '2026-10-10T15:00:00.000Z',
      '2026-10-10T16:00:00.000Z',
    ]);
  });

  it('oferece só o horário exato da grade', () => {
    const space = hall();
    const onGrid = DateRange.create(
      new Date('2026-10-10T19:00:00Z'),
      new Date('2026-10-10T23:00:00Z'),
    );
    const offGrid = DateRange.create(
      new Date('2026-10-10T20:00:00Z'),
      new Date('2026-10-11T00:00:00Z'),
    );

    expect(space.offersSlot(onGrid, TZ)).toBe(true);
    expect(space.isOpenFor(offGrid, TZ)).toBe(true);
    expect(space.offersSlot(offGrid, TZ)).toBe(false);
  });
});
