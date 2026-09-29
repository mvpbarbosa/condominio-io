import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import { type Page, type PageRequest, pageOffset, toPage } from '../../../../core/pagination/page';
import type { UnitFilter, UnitRepository } from '../../application/ports/unit.repository';
import type { Unit } from '../../domain/entities/unit';
import { toUnit } from '../persistence-mappers/condominium.mappers';

@Injectable()
export class PrismaUnitRepository implements UnitRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByIdForCondominium(id: string, condominiumId: string): Promise<Unit | null> {
    const row = await this.prisma.client().unit.findFirst({ where: { id, condominiumId } });
    return row ? toUnit(row) : null;
  }

  async existsWithIdentifier(
    condominiumId: string,
    blockId: string | undefined,
    identifier: string,
  ): Promise<boolean> {
    const found = await this.prisma.client().unit.findFirst({
      where: { condominiumId, blockId: blockId ?? null, identifier },
      select: { id: true },
    });
    return found !== null;
  }

  async findPage(filter: UnitFilter, page: PageRequest): Promise<Page<Unit>> {
    const where = {
      condominiumId: filter.condominiumId,
      ...(filter.blockId ? { blockId: filter.blockId } : {}),
    };
    const orderBy = [{ [page.sort?.field ?? 'identifier']: page.sort?.direction ?? 'asc' }];

    const [rows, total] = await Promise.all([
      this.prisma.client().unit.findMany({
        where,
        orderBy,
        skip: pageOffset(page),
        take: page.limit,
      }),
      this.prisma.client().unit.count({ where }),
    ]);

    return toPage(rows.map(toUnit), total, page);
  }

  async save(unit: Unit): Promise<void> {
    const type = unit.type;
    const status = unit.status;
    await this.prisma.client().unit.upsert({
      where: { id: unit.id },
      create: {
        id: unit.id,
        condominiumId: unit.condominiumId,
        blockId: unit.blockId ?? null,
        identifier: unit.identifier,
        type,
        status,
      },
      update: { identifier: unit.identifier, blockId: unit.blockId ?? null, type, status },
    });
  }
}
