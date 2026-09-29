import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import { type Page, type PageRequest, pageOffset, toPage } from '../../../../core/pagination/page';
import type { Prisma } from '../../../../generated/prisma/client';
import type {
  ResidentFilter,
  ResidentQuery,
  ResidentRow,
} from '../../application/ports/resident-query';

function unitCondition(filter: ResidentFilter): Prisma.PersonUnitWhereInput {
  if (filter.allowedUnitIds === null) {
    return filter.unitId ? { unitId: filter.unitId } : {};
  }
  // Morador comum só enxerga as próprias unidades, mesmo que peça outra pelo filtro.
  const allowed = filter.unitId
    ? filter.allowedUnitIds.filter((id) => id === filter.unitId)
    : filter.allowedUnitIds;
  return { unitId: { in: allowed } };
}

function orderBy(page: PageRequest): Prisma.PersonUnitOrderByWithRelationInput[] {
  const direction = page.sort?.direction ?? 'asc';
  if (page.sort?.field === 'startDate') {
    return [{ startDate: direction }, { id: 'asc' }];
  }
  return [{ person: { fullName: direction } }, { id: 'asc' }];
}

@Injectable()
export class PrismaResidentQuery implements ResidentQuery {
  constructor(private readonly prisma: PrismaService) {}

  async findPage(filter: ResidentFilter, page: PageRequest): Promise<Page<ResidentRow>> {
    const where: Prisma.PersonUnitWhereInput = {
      unit: { condominiumId: filter.condominiumId },
      ...unitCondition(filter),
      ...(filter.includeEnded ? {} : { endDate: null }),
    };

    const [rows, total] = await Promise.all([
      this.prisma.client().personUnit.findMany({
        where,
        include: {
          person: { select: { fullName: true, phone: true, cpfLast4: true } },
          unit: { select: { identifier: true, block: { select: { name: true } } } },
        },
        orderBy: orderBy(page),
        skip: pageOffset(page),
        take: page.limit,
      }),
      this.prisma.client().personUnit.count({ where }),
    ]);

    const data = rows.map((row): ResidentRow => ({
      personUnitId: row.id,
      personId: row.personId,
      fullName: row.person.fullName,
      phone: row.person.phone ?? undefined,
      cpfLast4: row.person.cpfLast4 ?? undefined,
      unitId: row.unitId,
      unitIdentifier: row.unit.identifier,
      blockName: row.unit.block?.name,
      relationType: row.relationType,
      startDate: row.startDate,
      endDate: row.endDate ?? undefined,
    }));
    return toPage(data, total, page);
  }
}
