import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import { type Page, type PageRequest, pageOffset, toPage } from '../../../../core/pagination/page';
import type { Prisma } from '../../../../generated/prisma/client';
import type { SpaceFilter, SpaceRepository } from '../../application/ports/space.repository';
import type { Space } from '../../domain/entities/space';
import { toSpace } from '../persistence-mappers/space.mappers';

const MS_PER_DAY = 86_400_000;

// Ontem em UTC cobre o "hoje" local de qualquer fuso do Brasil sem depender do condomínio aqui.
function aggregateInclude(now: Date): Prisma.SpaceInclude {
  return {
    schedules: { orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }] },
    exceptions: {
      where: { date: { gte: new Date(now.getTime() - MS_PER_DAY) } },
      orderBy: { date: 'asc' },
    },
    blocks: { where: { endAt: { gt: now } }, orderBy: { startAt: 'asc' } },
  };
}

@Injectable()
export class PrismaSpaceRepository implements SpaceRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByIdForCondominium(id: string, condominiumId: string): Promise<Space | null> {
    const row = await this.prisma.client().space.findFirst({
      where: { id, condominiumId },
      include: aggregateInclude(new Date()),
    });
    return row ? toSpace(row) : null;
  }

  async findPage(filter: SpaceFilter, page: PageRequest): Promise<Page<Space>> {
    const where: Prisma.SpaceWhereInput = {
      condominiumId: filter.condominiumId,
      ...(filter.status ? { status: filter.status } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.client().space.findMany({
        where,
        include: aggregateInclude(new Date()),
        orderBy: [{ name: page.sort?.direction ?? 'asc' }, { id: 'asc' }],
        skip: pageOffset(page),
        take: page.limit,
      }),
      this.prisma.client().space.count({ where }),
    ]);
    return toPage(rows.map(toSpace), total, page);
  }

  async existsWithName(condominiumId: string, name: string, exceptId?: string): Promise<boolean> {
    const found = await this.prisma.client().space.findFirst({
      where: {
        condominiumId,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    return found !== null;
  }

  // Grade é substituída inteira; exceções e bloqueios carregados são gravados por chave, sem
  // apagar o histórico que ficou fora da janela carregada.
  async save(space: Space): Promise<void> {
    const rules = space.rules;
    const data = {
      name: space.name,
      type: space.type,
      capacity: rules.capacity,
      guestLimit: rules.guestLimit,
      approvalRequired: rules.approvalRequired,
      reservationMode: rules.reservationMode,
      reservationDuration: rules.reservationDuration ?? null,
      minimumAdvance: rules.minimumAdvance,
      maximumAdvance: rules.maximumAdvance,
      cancellationPolicy: { ...rules.cancellationPolicy },
      reservationLimit: rules.reservationLimit ?? null,
      fee: rules.fee ?? null,
      status: space.status,
    };

    await this.prisma.runInTransaction(async () => {
      const tx = this.prisma.client();
      await tx.space.upsert({
        where: { id: space.id },
        create: {
          id: space.id,
          condominiumId: space.condominiumId,
          createdAt: space.createdAt,
          ...data,
        },
        update: data,
      });

      await tx.spaceSchedule.deleteMany({ where: { spaceId: space.id } });
      if (space.schedule.length > 0) {
        await tx.spaceSchedule.createMany({
          data: space.schedule.map((entry) => ({
            id: entry.id,
            spaceId: space.id,
            weekday: entry.weekday,
            startTime: entry.range.startTime,
            endTime: entry.range.endTime,
          })),
        });
      }

      for (const exception of space.exceptions) {
        const values = {
          isClosed: exception.isClosed,
          startTime: exception.range?.startTime ?? null,
          endTime: exception.range?.endTime ?? null,
        };
        await tx.spaceScheduleException.upsert({
          where: {
            spaceId_date: { spaceId: space.id, date: new Date(`${exception.date}T00:00:00Z`) },
          },
          create: {
            id: exception.id,
            spaceId: space.id,
            date: new Date(`${exception.date}T00:00:00Z`),
            ...values,
          },
          update: values,
        });
      }

      for (const block of space.blocks) {
        await tx.spaceBlock.upsert({
          where: { id: block.id },
          create: {
            id: block.id,
            spaceId: space.id,
            startAt: block.range.startAt,
            endAt: block.range.endAt,
            reason: block.reason,
            createdBy: block.createdBy,
            createdAt: block.createdAt,
          },
          update: {},
        });
      }
    });
  }
}
