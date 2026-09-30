export const RESERVATION_MAINTENANCE_JOBS = {
  expirePending: 'expire-pending',
  completeFinished: 'complete-finished',
} as const;

export type ReservationMaintenanceJob =
  (typeof RESERVATION_MAINTENANCE_JOBS)[keyof typeof RESERVATION_MAINTENANCE_JOBS];
