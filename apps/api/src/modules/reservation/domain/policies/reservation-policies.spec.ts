import { describe, expect, it } from 'vitest';
import { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { ReservationStatus } from '../entities/reservation-status';
import { ReservationConflictError, ReservationPolicyViolationError } from '../errors';
import type { ReservationRules } from '../value-objects/reservation-rules';
import { initialStatusFor } from './approval.policy';
import { assertNoConflict } from './no-conflicting-reservation.specification';
import { assertReservationAdvance } from './reservation-advance.policy';
import { assertCancellationAllowed } from './reservation-cancellation.policy';
import { assertReservationDuration } from './reservation-duration.policy';
import { assertReservationLimit } from './reservation-limit.policy';
import { assertSpaceCapacity } from './space-capacity.policy';

const RULES: ReservationRules = {
  capacity: 40,
  guestLimit: 30,
  approvalRequired: false,
  reservationMode: 'FIXED',
  reservationDuration: 240,
  minimumAdvance: 60,
  maximumAdvance: 1440,
  cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 120 },
};

const NOW = new Date('2026-10-10T12:00:00Z');
const minutesFromNow = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

function violation(run: () => void): string | undefined {
  try {
    run();
    return undefined;
  } catch (error) {
    expect(error).toBeInstanceOf(ReservationPolicyViolationError);
    return (error as ReservationPolicyViolationError).rule;
  }
}

describe('SpaceCapacityPolicy', () => {
  it('aceita até o limite exato de convidados', () => {
    expect(violation(() => assertSpaceCapacity(RULES, 30))).toBeUndefined();
  });

  it('recusa um convidado acima do limite', () => {
    expect(violation(() => assertSpaceCapacity(RULES, 31))).toBe('capacity');
  });

  it('respeita a capacidade quando ela é menor que o limite de convidados', () => {
    const tight = { ...RULES, capacity: 10, guestLimit: 10 };
    expect(violation(() => assertSpaceCapacity(tight, 10))).toBeUndefined();
    expect(violation(() => assertSpaceCapacity(tight, 11))).toBe('capacity');
  });
});

describe('ReservationAdvancePolicy', () => {
  it('aceita exatamente a antecedência mínima e a máxima', () => {
    expect(
      violation(() => assertReservationAdvance(RULES, minutesFromNow(60), NOW)),
    ).toBeUndefined();
    expect(
      violation(() => assertReservationAdvance(RULES, minutesFromNow(1440), NOW)),
    ).toBeUndefined();
  });

  it('recusa um minuto abaixo da mínima e um acima da máxima', () => {
    expect(violation(() => assertReservationAdvance(RULES, minutesFromNow(59), NOW))).toBe(
      'advance',
    );
    expect(violation(() => assertReservationAdvance(RULES, minutesFromNow(1441), NOW))).toBe(
      'advance',
    );
  });

  it('com mínima zero continua recusando o passado', () => {
    const noMinimum = { ...RULES, minimumAdvance: 0 };
    expect(violation(() => assertReservationAdvance(noMinimum, NOW, NOW))).toBeUndefined();
    expect(violation(() => assertReservationAdvance(noMinimum, minutesFromNow(-1), NOW))).toBe(
      'advance',
    );
  });
});

describe('ReservationDurationPolicy', () => {
  it('exige exatamente a duração configurada', () => {
    const exact = DateRange.create(minutesFromNow(60), minutesFromNow(300));
    const shorter = DateRange.create(minutesFromNow(60), minutesFromNow(299));

    expect(violation(() => assertReservationDuration(RULES, exact))).toBeUndefined();
    expect(violation(() => assertReservationDuration(RULES, shorter))).toBe('duration');
  });

  it('no dia inteiro, a duração é a da faixa, e quem confere é a grade', () => {
    const fullPeriod = { ...RULES, reservationMode: 'FULL_PERIOD' as const };
    const night = DateRange.create(minutesFromNow(60), minutesFromNow(60 + 14 * 60));

    expect(violation(() => assertReservationDuration(fullPeriod, night))).toBeUndefined();
  });
});

describe('ReservationLimitPolicy', () => {
  it('sem limite configurado não restringe', () => {
    expect(violation(() => assertReservationLimit(RULES, 1000))).toBeUndefined();
  });

  it('aceita até uma abaixo do limite e recusa ao atingir o limite', () => {
    const limited = { ...RULES, reservationLimit: 2 };
    expect(violation(() => assertReservationLimit(limited, 1))).toBeUndefined();
    expect(violation(() => assertReservationLimit(limited, 2))).toBe('limit');
  });
});

describe('ReservationCancellationPolicy', () => {
  const startAt = minutesFromNow(120);

  it('solicitante cancela no limite exato da antecedência', () => {
    expect(violation(() => assertCancellationAllowed(RULES, startAt, NOW, false))).toBeUndefined();
  });

  it('solicitante não cancela um minuto depois do limite', () => {
    expect(
      violation(() => assertCancellationAllowed(RULES, startAt, minutesFromNow(1), false)),
    ).toBe('cancellation');
  });

  it('solicitante não cancela quando o espaço não permite', () => {
    const blocked = {
      ...RULES,
      cancellationPolicy: { allowCancellation: false, minimumCancellationAdvance: 0 },
    };
    expect(violation(() => assertCancellationAllowed(blocked, startAt, NOW, false))).toBe(
      'cancellation',
    );
  });

  it('quem administra reservas cancela mesmo fora da regra', () => {
    expect(
      violation(() => assertCancellationAllowed(RULES, startAt, minutesFromNow(119), true)),
    ).toBeUndefined();
  });
});

describe('ApprovalPolicy', () => {
  it('confirma direto sem aprovação e deixa pendente com aprovação', () => {
    expect(initialStatusFor(RULES)).toBe(ReservationStatus.Confirmed);
    expect(initialStatusFor({ ...RULES, approvalRequired: true })).toBe(ReservationStatus.Pending);
  });
});

describe('NoConflictingReservationSpecification', () => {
  const period = DateRange.create(
    new Date('2026-10-10T19:00:00Z'),
    new Date('2026-10-10T23:00:00Z'),
  );

  it('aceita reserva encostada, porque o intervalo é semiaberto', () => {
    const before = DateRange.create(
      new Date('2026-10-10T15:00:00Z'),
      new Date('2026-10-10T19:00:00Z'),
    );
    expect(() => assertNoConflict([before], period)).not.toThrow();
  });

  it('recusa um minuto de sobreposição', () => {
    const overlapping = DateRange.create(
      new Date('2026-10-10T15:01:00Z'),
      new Date('2026-10-10T19:01:00Z'),
    );
    expect(() => assertNoConflict([overlapping], period)).toThrow(ReservationConflictError);
  });
});
