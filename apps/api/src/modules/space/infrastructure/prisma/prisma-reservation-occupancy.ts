import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import { DateRange } from '../../../../shared/domain/value-objects/date-range';
import type { ReservationOccupancy } from '../../application/ports/reservation-occupancy';

@Injectable()
export class PrismaReservationOccupancy implements ReservationOccupancy {
  constructor(private readonly prisma: PrismaService) {}

  async findOccupied(spaceId: string, window: DateRange): Promise<DateRange[]> {
    const rows = await this.prisma.client().reservation.findMany({
      where: {
        spaceId,
        status: { in: ['PENDING', 'CONFIRMED'] },
        startAt: { lt: window.endAt },
        endAt: { gt: window.startAt },
      },
      select: { startAt: true, endAt: true },
      orderBy: { startAt: 'asc' },
    });
    return rows.map((row) => DateRange.create(row.startAt, row.endAt));
  }
}
