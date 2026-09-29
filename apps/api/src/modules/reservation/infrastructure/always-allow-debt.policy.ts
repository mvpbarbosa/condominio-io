import { Injectable } from '@nestjs/common';
import type { DebtReservationPolicy } from '../application/ports/debt-reservation-policy';

// Padrão do MVP (RN-053): sem módulo financeiro, inadimplência não bloqueia reserva. Quando o
// financeiro existir, só esta implementação muda.
@Injectable()
export class AlwaysAllowDebtPolicy implements DebtReservationPolicy {
  allowsReservation(): Promise<boolean> {
    return Promise.resolve(true);
  }
}
