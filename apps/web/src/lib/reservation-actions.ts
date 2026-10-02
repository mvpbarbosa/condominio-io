import type { ReservationFilter, ReservationAction } from './api/reservations';
import type { Reservation } from './api/types';

export type ReservationTab = 'upcoming' | 'pending' | 'history';

export function filterFor(tab: ReservationTab, now: Date = new Date()): ReservationFilter {
  const instant = now.toISOString();
  if (tab === 'pending') return { status: 'PENDING', sort: 'startAt:asc' };
  if (tab === 'history') return { to: instant, sort: 'startAt:desc' };
  return { from: instant, sort: 'startAt:asc' };
}

// Espelha as regras da API (docs/04) só para decidir os botões; quem garante é a API, que recusa a
// ação fora da regra.
export function actionsFor(
  reservation: Reservation,
  userId: string,
  managesReservations: boolean,
  now: Date = new Date(),
): ReservationAction[] {
  const active = reservation.status === 'PENDING' || reservation.status === 'CONFIRMED';
  const finished = new Date(reservation.endAt).getTime() <= now.getTime();
  const actions: ReservationAction[] = [];
  if (managesReservations && reservation.status === 'PENDING') actions.push('approve', 'reject');
  if (active && !finished && (managesReservations || reservation.requestedByUserId === userId)) {
    actions.push('cancel');
  }
  return actions;
}
