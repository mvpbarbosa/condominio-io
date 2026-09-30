import { describe, expect, it } from 'vitest';
import {
  emptySpaceForm,
  formFieldOf,
  slotsInDay,
  type SpaceFormValues,
  toNewSpace,
} from '@/lib/space-form';

function form(overrides: Partial<SpaceFormValues> = {}): SpaceFormValues {
  const base = emptySpaceForm();
  const schedule = base.schedule.map((day, weekday) =>
    weekday === 6 ? { open: true, startTime: '10:00', endTime: '22:00' } : day,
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
      reservationDuration: 240,
      minimumAdvance: 24 * 60,
      maximumAdvance: 60 * 24 * 60,
      cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 48 * 60 },
      reservationLimit: 2,
      fee: '150.50',
      schedule: [{ weekday: 6, startTime: '10:00', endTime: '22:00' }],
    });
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

  it('aceita convidados até a capacidade e recusa acima dela', () => {
    expect(toNewSpace(form({ guestLimit: '40' })).errors.guestLimit).toBeUndefined();
    expect(toNewSpace(form({ guestLimit: '41' })).errors.guestLimit).toBeDefined();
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
    const schedule = emptySpaceForm().schedule.map((day, weekday) =>
      weekday === 0 ? { open: true, startTime: '10:00', endTime: '13:00' } : day,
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
    ['fee', { fee: '12.345' }],
    ['minimumAdvanceHours', { minimumAdvanceHours: '-1' }],
  ] as const)('aponta %s fora do permitido', (field, overrides) => {
    const { space, errors } = toNewSpace(form(overrides));

    expect(space).toBeUndefined();
    expect(errors[field]).toBeDefined();
  });
});

describe('slotsInDay', () => {
  it('conta os blocos da duração a partir da abertura', () => {
    expect(slotsInDay({ open: true, startTime: '10:00', endTime: '22:00' }, 240)).toBe(3);
    expect(slotsInDay({ open: true, startTime: '10:00', endTime: '21:00' }, 240)).toBe(2);
    expect(slotsInDay({ open: true, startTime: '00:00', endTime: '24:00' }, 1440)).toBe(1);
  });

  it('dia fechado ou invertido não oferece horário', () => {
    expect(slotsInDay({ open: false, startTime: '10:00', endTime: '22:00' }, 60)).toBe(0);
    expect(slotsInDay({ open: true, startTime: '22:00', endTime: '10:00' }, 60)).toBe(0);
  });
});

describe('formFieldOf', () => {
  it('leva o campo recusado pela API ao campo da tela', () => {
    expect(formFieldOf('maximumAdvance')).toBe('maximumAdvanceDays');
    expect(formFieldOf('cancellationPolicy.minimumCancellationAdvance')).toBe('cancellationHours');
    expect(formFieldOf('weekday')).toBe('schedule');
    expect(formFieldOf('desconhecido')).toBeUndefined();
  });
});
