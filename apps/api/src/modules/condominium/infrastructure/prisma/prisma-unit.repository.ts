import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import { type Page, type PageRequest, pageOffset, toPage } from '../../../../core/pagination/page';
import type { UnitFilter, UnitRepository } from '../../application/ports/unit.repository';
import type { Unit } from '../../domain/entities/unit';
import { UnitInUseError } from '../../domain/errors';
import { toUnit } from '../persistence-mappers/condominium.mappers';

function isForeignKeyViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2003';
}

export function structureLockKey(condominiumId: string): string {
  return `condominium-structure:${condominiumId}`;
}

@Injectable()
export class PrismaUnitRepository implements UnitRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByIdForCondominium(id: string, condominiumId: string): Promise<Unit | null> {
    const row = await this.prisma.client().unit.findFirst({ where: { id, condominiumId } });
    return row ? toUnit(row) : null;
  }

  async findManyForCondominium(ids: string[], condominiumId: string): Promise<Unit[]> {
    const rows = await this.prisma.client().unit.findMany({
      where: { id: { in: ids }, condominiumId },
      orderBy: [{ identifier: 'asc' }],
    });
    return rows.map(toUnit);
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

  async findIdentifiers(
    condominiumId: string,
    blockId: string | undefined,
    identifiers: string[],
  ): Promise<string[]> {
    const rows = await this.prisma.client().unit.findMany({
      where: { condominiumId, blockId: blockId ?? null, identifier: { in: identifiers } },
      select: { identifier: true },
    });
    return rows.map((row) => row.identifier);
  }

  // Como a trava de reserva do ADR-0018: solta no commit ou no rollback.
  async lockStructure(condominiumId: string): Promise<void> {
    await this.prisma.client()
      .$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${structureLockKey(condominiumId)}, 0))`;
  }

  async assignUnitsWithoutBlock(condominiumId: string, blockId: string): Promise<number> {
    const result = await this.prisma.client().unit.updateMany({
      where: { condominiumId, blockId: null },
      data: { blockId },
    });
    return result.count;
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

  async deleteMany(ids: string[], condominiumId: string): Promise<void> {
    if (ids.length === 0) return;
    try {
      await this.prisma.client().unit.deleteMany({ where: { id: { in: ids }, condominiumId } });
    } catch (error) {
      if (isForeignKeyViolation(error)) throw new UnitInUseError();
      throw error;
    }
  }

  async saveMany(units: Unit[]): Promise<void> {
    if (units.length === 0) return;
    await this.prisma.client().unit.createMany({
      data: units.map((unit) => ({
        id: unit.id,
        condominiumId: unit.condominiumId,
        blockId: unit.blockId ?? null,
        identifier: unit.identifier,
        type: unit.type,
        status: unit.status,
      })),
    });
  }
}
