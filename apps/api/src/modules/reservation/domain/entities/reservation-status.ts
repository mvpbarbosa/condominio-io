export enum ReservationStatus {
  Pending = 'PENDING',
  Confirmed = 'CONFIRMED',
  Rejected = 'REJECTED',
  Cancelled = 'CANCELLED',
  Expired = 'EXPIRED',
  Completed = 'COMPLETED',
}

// Estados que ocupam o horário: os mesmos do filtro da constraint reservations_no_overlap.
export const ACTIVE_STATUSES = [ReservationStatus.Pending, ReservationStatus.Confirmed];

// Estados que contam para o limite de reservas: a reserva aconteceu ou ainda vai acontecer.
export const COUNTED_STATUSES = [
  ReservationStatus.Pending,
  ReservationStatus.Confirmed,
  ReservationStatus.Completed,
];
