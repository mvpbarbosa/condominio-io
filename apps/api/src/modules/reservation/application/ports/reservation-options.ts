export const RESERVATION_OPTIONS = Symbol('ReservationOptions');

export interface ReservationOptions {
  // Quanto tempo uma reserva pendente segura o horário antes de expirar (RN-042).
  pendingTtlMinutes: number;
}
