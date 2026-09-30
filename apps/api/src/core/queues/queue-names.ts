// Catálogo das filas: o módulo dono registra o processor, o core registra a fila e checa a saúde.
export const QUEUES = {
  reservationMaintenance: 'reservation-maintenance',
  notifications: 'notifications',
} as const;

export const ALL_QUEUES: string[] = Object.values(QUEUES);
