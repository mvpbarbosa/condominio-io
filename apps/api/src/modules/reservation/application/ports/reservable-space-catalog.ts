import type { DateRange } from '../../../../shared/domain/value-objects/date-range';
import type { ReservationRules } from '../../domain/value-objects/reservation-rules';

export const RESERVABLE_SPACE_CATALOG = Symbol('ReservableSpaceCatalog');

// O que a reserva precisa saber do espaço, sem conhecer o aggregate do outro contexto.
export interface ReservableSpace {
  id: string;
  isActive: boolean;
  rules: ReservationRules;
  // Verdadeiro só quando o período é um dos horários da grade do dia (ADR-0014).
  offersSlot(period: DateRange, timeZone: string): boolean;
}

export interface ReservableSpaceCatalog {
  findForReservation(spaceId: string, condominiumId: string): Promise<ReservableSpace | null>;
}
