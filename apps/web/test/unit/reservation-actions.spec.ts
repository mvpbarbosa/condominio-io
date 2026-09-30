import { describe, expect, it } from 'vitest';
import { policyMessage } from '@/lib/api/reservations';
import type { Reservation, ReservationStatus } from '@/lib/api/types';
import { actionsFor, filterFor } from '@/lib/reservation-actions';

const NOW = new Date('2030-01-01T12:00:00Z');

function reservation(status: ReservationStatus, overrides: Partial<Reservation> = {}): Reservation {
  return {
    id: 'r1',
    spaceId: 's1',
    unitId: 'u1',
    requestedByUserId: 'moradora',
    status,
    startAt: '2030-01-05T13:00:00.000Z',
    endAt: '2030-01-05T15:00:00.000Z',
    guestCount: 0,
    guests: [],
    visitorVehicles: [],
    createdAt: '2030-01-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('actionsFor', () => {
  it('quem aprova vê aprovar, recusar e cancelar na pendente', () => {
    expect(actionsFor(reservation('PENDING'), 'sindico', true, NOW)).toEqual([
      'approve',
      'reject',
      'cancel',
    ]);
  });

  it('quem pediu cancela a própria reserva ativa, e mais ninguém sem permissão', () => {
    expect(actionsFor(reservation('CONFIRMED'), 'moradora', false, NOW)).toEqual(['cancel']);
    expect(actionsFor(reservation('CONFIRMED'), 'vizinho', false, NOW)).toEqual([]);
  });

  it('reserva encerrada ou que já terminou não tem ação', () => {
    expect(actionsFor(reservation('CANCELLED'), 'moradora', true, NOW)).toEqual([]);
    const past = reservation('CONFIRMED', { endAt: '2029-12-31T15:00:00.000Z' });
    expect(actionsFor(past, 'moradora', false, NOW)).toEqual([]);
  });
});

describe('filterFor', () => {
  it('monta o filtro de cada aba a partir de agora', () => {
    expect(filterFor('upcoming', NOW)).toEqual({ from: NOW.toISOString(), sort: 'startAt:asc' });
    expect(filterFor('pending', NOW)).toEqual({ status: 'PENDING', sort: 'startAt:asc' });
    expect(filterFor('history', NOW)).toEqual({ to: NOW.toISOString(), sort: 'startAt:desc' });
  });
});

describe('policyMessage', () => {
  it('explica pela regra que o campo aponta', () => {
    expect(policyMessage([{ field: 'guests', messages: [] }], 'genérica')).toBe(
      'O número de convidados passa do limite do espaço.',
    );
    expect(policyMessage([{ field: 'unitId', messages: [] }], 'genérica')).toContain('limite');
  });

  it('sem detalhe conhecido, fica a mensagem de reserva', () => {
    expect(policyMessage(undefined, 'genérica')).toBe('genérica');
    expect(policyMessage([{ field: 'outro' }], 'genérica')).toBe('genérica');
  });
});
