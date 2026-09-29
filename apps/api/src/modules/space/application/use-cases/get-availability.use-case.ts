import { Inject, Injectable } from '@nestjs/common';
import { assertDateOnly } from '../../../../shared/domain/local-time';
import { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { CLOCK, type Clock } from '../../../identity/application/ports/clock';
import { SpaceNotFoundError } from '../../domain/errors';
import { isWithinAdvance } from '../../domain/value-objects/advance-window';
import { RESERVATION_OCCUPANCY, type ReservationOccupancy } from '../ports/reservation-occupancy';
import { SPACE_REPOSITORY, type SpaceRepository } from '../ports/space.repository';

const MS_PER_MINUTE = 60_000;

export interface GetAvailabilityCommand {
  condominiumId: string;
  spaceId: string;
  date: string;
  timeZone: string;
}

export interface Availability {
  date: string;
  timeZone: string;
  reservationDurationMinutes: number;
  // Horário de funcionamento do dia, já sem bloqueios.
  openWindows: DateRange[];
  // O que sobra depois das reservas ativas.
  freeWindows: DateRange[];
  // Horários do tamanho da reserva que cabem nas janelas livres e respeitam a antecedência.
  slots: DateRange[];
}

function slotsOf(windows: DateRange[], minutes: number): DateRange[] {
  const step = minutes * MS_PER_MINUTE;
  return windows.flatMap((window) => {
    const slots: DateRange[] = [];
    for (
      let start = window.startAt.getTime();
      start + step <= window.endAt.getTime();
      start += step
    ) {
      slots.push(DateRange.create(new Date(start), new Date(start + step)));
    }
    return slots;
  });
}

// Disponibilidade é leitura de apoio para a tela: quem garante que não há conflito é a reserva, com
// a policy e a constraint de exclusão do banco (docs/01 seção 7).
@Injectable()
export class GetAvailabilityUseCase {
  constructor(
    @Inject(SPACE_REPOSITORY) private readonly spaces: SpaceRepository,
    @Inject(RESERVATION_OCCUPANCY) private readonly occupancy: ReservationOccupancy,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: GetAvailabilityCommand): Promise<Availability> {
    const date = assertDateOnly('date', command.date);
    const space = await this.spaces.findByIdForCondominium(command.spaceId, command.condominiumId);
    if (!space) {
      throw new SpaceNotFoundError();
    }

    const openWindows = space.openWindowsOn(date, command.timeZone);
    const occupied =
      openWindows.length === 0
        ? []
        : await this.occupancy.findOccupied(
            space.id,
            DateRange.create(openWindows[0].startAt, openWindows[openWindows.length - 1].endAt),
          );
    const freeWindows = openWindows.flatMap((window) => window.subtract(occupied));

    const now = this.clock.now();
    const rules = space.rules;
    const slots = slotsOf(freeWindows, rules.reservationDuration).filter((slot) =>
      isWithinAdvance(rules, slot.startAt, now),
    );

    return {
      date,
      timeZone: command.timeZone,
      reservationDurationMinutes: rules.reservationDuration,
      openWindows,
      freeWindows,
      slots,
    };
  }
}
