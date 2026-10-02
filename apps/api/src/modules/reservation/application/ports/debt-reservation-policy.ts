export const DEBT_RESERVATION_POLICY = Symbol('DebtReservationPolicy');

// RN-052 e RN-053: a reserva consulta uma política, sem acoplar a um módulo financeiro. A
// implementação padrão do MVP sempre permite.
export interface DebtReservationPolicy {
  allowsReservation(unitId: string, condominiumId: string): Promise<boolean>;
}
