import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type { PersonUnitRepository } from '../../application/ports/person-unit.repository';
import type { PersonUnit } from '../../domain/entities/person-unit';
import { toPersonUnit } from '../persistence-mappers/people.mappers';

@Injectable()
export class PrismaPersonUnitRepository implements PersonUnitRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByPerson(personId: string): Promise<PersonUnit[]> {
    const rows = await this.prisma.client().personUnit.findMany({
      where: { personId },
      orderBy: { startDate: 'asc' },
    });
    return rows.map(toPersonUnit);
  }

  // Vínculo aberto é o que ainda não tem endDate: encerramento com data futura já conta como
  // encerrado para fins de novo encerramento.
  async findActiveByPersonAndUnit(personId: string, unitId: string): Promise<PersonUnit | null> {
    const row = await this.prisma.client().personUnit.findFirst({
      where: { personId, unitId, endDate: null },
      orderBy: { startDate: 'desc' },
    });
    return row ? toPersonUnit(row) : null;
  }

  async findUnitIdsForUser(userId: string, condominiumId: string): Promise<string[]> {
    const rows = await this.prisma.client().personUnit.findMany({
      where: { endDate: null, person: { user: { id: userId } }, unit: { condominiumId } },
      select: { unitId: true },
      distinct: ['unitId'],
    });
    return rows.map((row) => row.unitId);
  }

  async save(link: PersonUnit): Promise<void> {
    await this.prisma.client().personUnit.upsert({
      where: { id: link.id },
      create: {
        id: link.id,
        personId: link.personId,
        unitId: link.unitId,
        relationType: link.relationType,
        startDate: link.startDate,
        endDate: link.endDate ?? null,
        createdAt: link.createdAt,
      },
      update: { endDate: link.endDate ?? null },
    });
  }
}
