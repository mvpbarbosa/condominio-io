import { Inject, Injectable } from '@nestjs/common';
import type { DateRange } from '../../../shared/domain/value-objects/date-range';
import {
  SPACE_REPOSITORY,
  type SpaceRepository,
} from '../../space/application/ports/space.repository';
import type {
  ReservableSpace,
  ReservableSpaceCatalog,
} from '../application/ports/reservable-space-catalog';

// Traduz o aggregate do módulo de espaços para a visão que a reserva usa (ADR-0014).
@Injectable()
export class SpaceCatalogAdapter implements ReservableSpaceCatalog {
  constructor(@Inject(SPACE_REPOSITORY) private readonly spaces: SpaceRepository) {}

  async findForReservation(
    spaceId: string,
    condominiumId: string,
  ): Promise<ReservableSpace | null> {
    const space = await this.spaces.findByIdForCondominium(spaceId, condominiumId);
    if (!space) return null;

    const rules = space.rules;
    return {
      id: space.id,
      isActive: space.isActive,
      rules: {
        capacity: rules.capacity,
        guestLimit: rules.guestLimit,
        approvalRequired: rules.approvalRequired,
        reservationMode: rules.reservationMode,
        reservationDuration: rules.reservationDuration,
        minimumAdvance: rules.minimumAdvance,
        maximumAdvance: rules.maximumAdvance,
        cancellationPolicy: { ...rules.cancellationPolicy },
        reservationLimit: rules.reservationLimit,
      },
      offersSlot: (period: DateRange, timeZone: string) => space.offersSlot(period, timeZone),
    };
  }
}
