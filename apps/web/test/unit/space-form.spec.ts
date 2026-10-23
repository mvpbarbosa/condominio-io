import { describe, expect, it } from 'vitest';
import {
  crossesMidnight,
  emptySpaceForm,
  fitScheduleToDuration,
  formFieldOf,
  FULL_PERIOD,
  type ScheduleDay,
  slotsInDay,
  slotTimes,
  type SpaceFormValues,
  toNewSpace,
  valuesFromSpace,
} from '@/lib/space-form';

function day(startTime: string, endTime: string, open = true, allDay = false): ScheduleDay {
  return { open, allDay, startTime, endTime };
}

function form(overrides: Partial<SpaceFormValues> = {}): SpaceFormValues {
  const base = emptySpaceForm();
  const schedule = base.schedule.map((item, weekday) =>
    weekday === 6 ? day('10:00', '22:00') : item,
  );
  return {
    ...base,
    name: 'Salão de festas',
    capacity: '40',
    guestLimit: '30',
    schedule,
    ...overrides,
  };
}

describe('toNewSpace', () => {
  it('converte horas e dias em minutos e envia só os dias abertos', () => {
    const { space, errors } = toNewSpace(
      form({ reservationLimit: '2', fee: '150,50', cancellationHours: '48' }),
    );

    expect(errors).toEqual({});
    expect(space).toEqual({
      name: 'Salão de festas',
      type: 'party_hall',
      capacity: 40,
      guestLimit: 30,
      approvalRequired: false,
      reservationMode: 'FIXED',
      reservationDuration: 240,
      minimumAdvance: 24 * 60,
      maximumAdvance: 60 * 24 * 60,
      cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 48 * 60 },
      reservationLimit: 2,
      fee: '150.50',
      schedule: [{ weekday: 6, startTime: '10:00', endTime: '22:00' }],
    });
  });

  it('no dia inteiro não envia duração, e sem horário próprio o dia vai de 00:00 a 24:00', () => {
    const schedule = emptySpaceForm().schedule.map((item, weekday) =>
      weekday === 6
        ? day('12:00', '02:00')
        : weekday === 0
          ? day('10:00', '22:00', true, true)
          : item,
    );
    const { space } = toNewSpace(form({ duration: FULL_PERIOD, schedule }));

    expect(space?.reservationMode).toBe('FULL_PERIOD');
    expect(space).not.toHaveProperty('reservationDuration');
    expect(space?.schedule).toEqual([
      { weekday: 0, startTime: '00:00', endTime: '24:00' },
      { weekday: 6, startTime: '12:00', endTime: '02:00' },
    ]);
  });

  it('fechamento à meia-noite vai como 24:00, e antes da abertura é do dia seguinte', () => {
    const schedule = emptySpaceForm().schedule.map((item, weekday) =>
      weekday === 5 ? day('18:00', '00:00') : weekday === 6 ? day('20:00', '02:00') : item,
    );
    const { space, errors } = toNewSpace(form({ duration: '120', schedule }));

    expect(errors).toEqual({});
    expect(space?.schedule).toEqual([
      { weekday: 5, startTime: '18:00', endTime: '24:00' },
      { weekday: 6, startTime: '20:00', endTime: '02:00' },
    ]);
  });

  it('deixa limite e taxa de fora quando ficam em branco', () => {
    const { space } = toNewSpace(form());

    expect(space).not.toHaveProperty('reservationLimit');
    expect(space).not.toHaveProperty('fee');
  });

  it('sem cancelamento, a antecedência de cancelar vai zerada', () => {
    const { space } = toNewSpace(form({ allowCancellation: false, cancellationHours: 'x' }));

    expect(space?.cancellationPolicy).toEqual({
      allowCancellation: false,
      minimumCancellationAdvance: 0,
    });
  });

  it('aceita convidados até a capacidade e recusa acima dela, dizendo o limite', () => {
    expect(toNewSpace(form({ guestLimit: '40' })).errors.guestLimit).toBeUndefined();
    expect(toNewSpace(form({ guestLimit: '41' })).errors.guestLimit).toBe(
      'Informe de 0 a 40: o limite não passa da capacidade.',
    );
  });

  it('aceita antecedência máxima igual à mínima e recusa menor', () => {
    const equal = toNewSpace(form({ minimumAdvanceHours: '48', maximumAdvanceDays: '2' }));
    const shorter = toNewSpace(form({ minimumAdvanceHours: '49', maximumAdvanceDays: '2' }));

    expect(equal.errors.maximumAdvanceDays).toBeUndefined();
    expect(shorter.errors.maximumAdvanceDays).toBe('Não pode ser menor que a antecedência mínima.');
  });

  it('exige ao menos um dia aberto', () => {
    const closed = emptySpaceForm().schedule;
    const { space, errors } = toNewSpace(form({ schedule: closed }));

    expect(space).toBeUndefined();
    expect(errors.schedule).toBe('Abra o espaço em ao menos um dia da semana.');
  });

  it('recusa o dia que não comporta nenhuma reserva da duração escolhida', () => {
    const schedule = emptySpaceForm().schedule.map((item, weekday) =>
      weekday === 0 ? day('10:00', '13:00') : item,
    );

    expect(toNewSpace(form({ schedule })).errors.schedule).toBe(
      'Domingo: o horário precisa comportar ao menos uma reserva de 4 horas.',
    );
  });

  it.each([
    ['capacity', { capacity: '0' }],
    ['capacity', { capacity: '10001' }],
    ['name', { name: 'S' }],
    ['reservationLimit', { reservationLimit: '0' }],
    ['fee', { fee: '12,345' }],
    ['minimumAdvanceHours', { minimumAdvanceHours: '-1' }],
  ] as const)('aponta %s fora do permitido', (field, overrides) => {
    const { space, errors } = toNewSpace(form(overrides));

    expect(space).toBeUndefined();
    expect(errors[field]).toBeDefined();
  });
});

describe('horários do dia', () => {
  it('conta os blocos da duração a partir da abertura, inclusive depois da meia-noite', () => {
    expect(slotsInDay(day('10:00', '22:00'), '240')).toBe(3);
    expect(slotsInDay(day('10:00', '21:00'), '240')).toBe(2);
    expect(slotsInDay(day('20:00', '02:00'), '120')).toBe(3);
    expect(slotsInDay(day('00:00', '00:00'), '720')).toBe(2);
    expect(slotTimes(day('20:00', '02:00'), '120')).toEqual([
      '20:00 às 22:00',
      '22:00 às 24:00',
      '00:00 às 02:00',
    ]);
  });

  it('no dia inteiro, cada dia aberto é uma reserva só', () => {
    expect(slotsInDay(day('12:00', '02:00'), FULL_PERIOD)).toBe(1);
    expect(slotTimes(day('10:00', '22:00', true, true), FULL_PERIOD)).toEqual(['00:00 às 24:00']);
    expect(slotTimes(day('12:00', '02:00'), FULL_PERIOD)).toEqual(['12:00 às 02:00']);
  });

  it('dia fechado ou com início igual ao fim não oferece horário', () => {
    expect(slotsInDay(day('10:00', '22:00', false), '60')).toBe(0);
    expect(slotsInDay(day('10:00', '10:00'), '60')).toBe(0);
  });

  it('diz quando o fechamento é no dia seguinte, e meia-noite não é', () => {
    expect(crossesMidnight('12:00', '02:00')).toBe(true);
    expect(crossesMidnight('18:00', '00:00')).toBe(false);
    expect(crossesMidnight('10:00', '22:00')).toBe(false);
  });
});

describe('fitScheduleToDuration', () => {
  it('ajusta o fechamento a um número inteiro de horários, sem mexer no dia fechado', () => {
    const schedule = [
      day('10:00', '22:00'),
      day('10:00', '21:00'),
      day('10:00', '12:00'),
      day('10:00', '21:00', false),
    ];

    expect(fitScheduleToDuration(schedule, '240').map((item) => item.endTime)).toEqual([
      '22:00',
      '18:00',
      '14:00',
      '21:00',
    ]);
    expect(fitScheduleToDuration(schedule, FULL_PERIOD)).toBe(schedule);
  });
});

describe('valuesFromSpace', () => {
  it('traz o dia inteiro e mostra 24:00 como 00:00 no campo de hora', () => {
    const { values } = valuesFromSpace({
      name: 'Salão',
      type: 'party_hall',
      capacity: 40,
      guestLimit: 10,
      approvalRequired: false,
      reservationMode: 'FULL_PERIOD',
      minimumAdvance: 60,
      maximumAdvance: 1440,
      cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 60 },
      schedule: [
        { weekday: 0, startTime: '00:00', endTime: '24:00' },
        { weekday: 6, startTime: '18:00', endTime: '24:00' },
      ],
    });

    expect(values.duration).toBe(FULL_PERIOD);
    expect(values.schedule[0]).toMatchObject({ open: true, allDay: true });
    expect(values.schedule[6]).toMatchObject({ allDay: false, endTime: '00:00' });
  });
});

describe('formFieldOf', () => {
  it('leva o campo recusado pela API ao campo da tela', () => {
    expect(formFieldOf('maximumAdvance')).toBe('maximumAdvanceDays');
    expect(formFieldOf('cancellationPolicy.minimumCancellationAdvance')).toBe('cancellationHours');
    expect(formFieldOf('weekday')).toBe('schedule');
    expect(formFieldOf('reservationMode')).toBe('duration');
    expect(formFieldOf('desconhecido')).toBeUndefined();
  });
});
