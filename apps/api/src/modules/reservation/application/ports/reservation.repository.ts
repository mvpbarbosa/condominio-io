import type { Page, PageRequest } from '../../../../core/pagination/page';
import type { DateRange } from '../../../../shared/domain/value-objects/date-range';
import type { Reservation } from '../../domain/entities/reservation';
import type { ReservationStatus } from '../../domain/entities/reservation-status';

export const RESERVATION_REPOSITORY = Symbol('ReservationRepository');

export interface ReservationFilter {
  condominiumId: string;
  // null significa sem restrição; lista restringe às unidades do usuário (escopo do morador).
  allowedUnitIds: string[] | null;
  spaceId?: string;
  unitId?: string;
  status?: ReservationStatus;
  from?: Date;
  to?: Date;
}

export interface ReservationRepository {
  findByIdForCondominium(id: string, condominiumId: string): Promise<Reservation | null>;
  findPage(filter: ReservationFilter, page: PageRequest): Promise<Page<Reservation>>;
  findActiveOverlapping(spaceId: string, period: DateRange): Promise<DateRange[]>;
  countForUnit(
    unitId: string,
    spaceId: string,
    window: DateRange,
    statuses: ReservationStatus[],
  ): Promise<number>;
  findExpiredPending(now: Date, limit: number): Promise<Reservation[]>;
  findFinishedConfirmed(now: Date, limit: number): Promise<Reservation[]>;
  // Traduz a violação da constraint de exclusão para RESERVATION_CONFLICT.
  save(reservation: Reservation): Promise<void>;
}
