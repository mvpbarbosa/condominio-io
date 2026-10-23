// Visão das regras do espaço que a reserva consome. É um contrato do próprio contexto de reserva:
// o domínio de reserva não importa o domínio de espaço (ADR-0014).
export interface ReservationRules {
  capacity: number;
  guestLimit: number;
  approvalRequired: boolean;
  // FULL_PERIOD: a reserva é a faixa de funcionamento inteira, e a grade é quem confere (ADR-0033).
  reservationMode: 'FIXED' | 'FULL_PERIOD';
  reservationDuration?: number;
  minimumAdvance: number;
  maximumAdvance: number;
  cancellationPolicy: {
    allowCancellation: boolean;
    minimumCancellationAdvance: number;
  };
  reservationLimit?: number;
}
