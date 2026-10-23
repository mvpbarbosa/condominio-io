import { describe, expect, it } from 'vitest';
import {
  changesFromRules,
  type NewSpace,
  type SpaceView,
  toNewSpace,
  valuesFromSpace,
} from '@/lib/space-form';

const SPACE: SpaceView = {
  name: 'Salão de festas',
  type: 'party_hall',
  capacity: 40,
  guestLimit: 30,
  approvalRequired: true,
  reservationMode: 'FIXED',
  reservationDuration: 240,
  minimumAdvance: 24 * 60,
  maximumAdvance: 60 * 24 * 60,
  cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 48 * 60 },
  reservationLimit: 2,
  fee: '150.00',
  schedule: [
    { weekday: 6, startTime: '10:00', endTime: '22:00' },
    { weekday: 0, startTime: '10:00', endTime: '18:00' },
  ],
};

describe('valuesFromSpace', () => {
  it('leva o espaço da API ao formulário e volta sem mudar nada', () => {
    const { values, scheduleLocked } = valuesFromSpace(SPACE);

    expect(scheduleLocked).toBe(false);
    expect(values.fee).toBe('150,00');
    expect(toNewSpace(values).space).toEqual({
      ...SPACE,
      schedule: [
        { weekday: 0, startTime: '10:00', endTime: '18:00' },
        { weekday: 6, startTime: '10:00', endTime: '22:00' },
      ],
    });
  });

  it('valor que não fecha em horas inteiras aparece com a fração e pede correção', () => {
    const { values } = valuesFromSpace({ ...SPACE, minimumAdvance: 90 });

    expect(values.minimumAdvanceHours).toBe('1.50');
    expect(toNewSpace(values).errors.minimumAdvanceHours).toBeDefined();
  });

  it('dia com mais de um horário trava a grade no formulário', () => {
    const { scheduleLocked } = valuesFromSpace({
      ...SPACE,
      schedule: [...SPACE.schedule, { weekday: 6, startTime: '08:00', endTime: '09:00' }],
    });

    expect(scheduleLocked).toBe(true);
  });

  it('sem limite nem taxa, os campos ficam em branco', () => {
    const { values } = valuesFromSpace({ ...SPACE, reservationLimit: undefined, fee: undefined });

    expect(values.reservationLimit).toBe('');
    expect(values.fee).toBe('');
  });
});

describe('changesFromRules', () => {
  it('limite e taxa em branco vão como null, para a API tirar a regra', () => {
    const { values } = valuesFromSpace(SPACE);
    const rules = toNewSpace({ ...values, reservationLimit: '', fee: '' }).space as NewSpace;

    expect(changesFromRules(rules)).toMatchObject({ reservationLimit: null, fee: null });
    expect(changesFromRules({ ...rules, reservationLimit: 3, fee: '90.00' })).toMatchObject({
      reservationLimit: 3,
      fee: '90.00',
    });
  });
});
