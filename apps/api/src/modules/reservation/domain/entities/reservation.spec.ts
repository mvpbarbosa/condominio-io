import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { ReservationExpiredError, ReservationInvalidTransitionError } from '../errors';
import { Reservation } from './reservation';
import { ReservationStatus } from './reservation-status';

const NOW = new Date('2026-10-01T12:00:00Z');
const PERIOD = DateRange.create(new Date('2026-10-10T19:00:00Z'), new Date('2026-10-10T23:00:00Z'));

function request(
  initialStatus = ReservationStatus.Pending,
  overrides: Partial<Parameters<typeof Reservation.request>[0]> = {},
): Reservation {
  const reservation = Reservation.request({
    condominiumId: 'cond-1',
    spaceId: 'space-1',
    unitId: 'unit-1',
    requestedByUserId: 'user-1',
    period: PERIOD,
    initialStatus,
    pendingExpiresAt: new Date('2026-10-02T12:00:00Z'),
    guests: [{ name: ' Ana   Souza ', phone: '(11) 91234-5678' }],
    visitorVehicles: [{ plate: 'abc-1d23', model: 'Onix' }],
    now: NOW,
    ...overrides,
  });
  return reservation;
}

function events(reservation: Reservation): string[] {
  return reservation.pullDomainEvents().map((event) => event.name);
}

describe('Reservation', () => {
  it('pendente segura o horário até o prazo e registra a criação', () => {
    const reservation = request();

    expect(reservation.status).toBe(ReservationStatus.Pending);
    expect(reservation.isActive).toBe(true);
    expect(reservation.expiresAt).toEqual(new Date('2026-10-02T12:00:00Z'));
    expect(reservation.guests[0]).toMatchObject({ name: 'Ana Souza', phone: '+5511912345678' });
    expect(reservation.visitorVehicles[0].plate.value).toBe('ABC1D23');
    expect(reservation.guestCount).toBe(1);
    expect(events(reservation)).toEqual(['reservation.created']);
  });

  it('prazo da pendente nunca passa do início da reserva', () => {
    const reservation = request(ReservationStatus.Pending, {
      pendingExpiresAt: new Date('2026-10-20T00:00:00Z'),
    });

    expect(reservation.expiresAt).toEqual(PERIOD.startAt);
  });

  it('confirmada direto não tem prazo', () => {
    expect(request(ReservationStatus.Confirmed).expiresAt).toBeUndefined();
  });

  it('aprova pendente dentro do prazo', () => {
    const reservation = request();
    reservation.pullDomainEvents();

    reservation.approve(NOW);

    expect(reservation.status).toBe(ReservationStatus.Confirmed);
    expect(reservation.expiresAt).toBeUndefined();
    expect(events(reservation)).toEqual(['reservation.approved']);
  });

  it('não aprova pendente vencida nem reserva que não está pendente', () => {
    expect(() => request().approve(new Date('2026-10-02T12:00:00Z'))).toThrow(
      ReservationExpiredError,
    );
    expect(() => request(ReservationStatus.Confirmed).approve(NOW)).toThrow(
      ReservationInvalidTransitionError,
    );
  });

  it('rejeita só pendente', () => {
    const reservation = request();
    reservation.reject(NOW);

    expect(reservation.status).toBe(ReservationStatus.Rejected);
    expect(reservation.isActive).toBe(false);
    expect(() => reservation.reject(NOW)).toThrow(ReservationInvalidTransitionError);
  });

  it('cancela ativa antes do fim e recusa depois que terminou', () => {
    const reservation = request(ReservationStatus.Confirmed);
    reservation.cancel(NOW);
    expect(reservation.status).toBe(ReservationStatus.Cancelled);

    const finished = request(ReservationStatus.Confirmed);
    expect(() => finished.cancel(new Date('2026-10-11T00:00:00Z'))).toThrow(
      ReservationInvalidTransitionError,
    );
  });

  it('expira uma vez só, sem duplicar evento (RN-043)', () => {
    const reservation = request();
    reservation.pullDomainEvents();
    const later = new Date('2026-10-02T12:00:00Z');

    expect(reservation.expire(later)).toBe(true);
    expect(reservation.expire(later)).toBe(false);
    expect(reservation.status).toBe(ReservationStatus.Expired);
    expect(events(reservation)).toEqual(['reservation.expired']);
  });

  it('não expira antes do prazo nem reserva confirmada', () => {
    expect(request().expire(NOW)).toBe(false);
    expect(request(ReservationStatus.Confirmed).expire(new Date('2026-12-01T00:00:00Z'))).toBe(
      false,
    );
  });

  it('conclui confirmada depois do fim', () => {
    const reservation = request(ReservationStatus.Confirmed);

    expect(reservation.complete(NOW)).toBe(false);
    expect(reservation.complete(new Date('2026-10-11T00:00:00Z'))).toBe(true);
    expect(reservation.status).toBe(ReservationStatus.Completed);
  });

  it('valida convidados e veículos', () => {
    expect(() => request(ReservationStatus.Pending, { guests: [{ name: 'A' }] })).toThrow(
      InvalidValueError,
    );
    expect(() =>
      request(ReservationStatus.Pending, { visitorVehicles: [{ plate: 'ABCD123' }] }),
    ).toThrow(InvalidValueError);
    expect(() =>
      request(ReservationStatus.Pending, {
        visitorVehicles: [{ plate: 'ABC1D23' }, { plate: 'abc-1d23' }],
      }),
    ).toThrow(InvalidValueError);
  });
});
