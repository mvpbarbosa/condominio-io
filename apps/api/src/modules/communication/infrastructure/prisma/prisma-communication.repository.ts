import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import { type Page, type PageRequest, pageOffset, toPage } from '../../../../core/pagination/page';
import type { Prisma } from '../../../../generated/prisma/client';
import type {
  AudienceReach,
  CommunicationFilter,
  CommunicationRepository,
} from '../../application/ports/communication.repository';
import { type AudienceScope, Communication } from '../../domain/entities/communication';

interface CommunicationRow {
  id: string;
  condominiumId: string;
  title: string;
  body: string;
  createdBy: string;
  createdAt: Date;
  publishedAt: Date | null;
  audiences: { scope: string; targetId: string | null }[];
}

function toCommunication(row: CommunicationRow): Communication {
  return Communication.restore(row.id, {
    condominiumId: row.condominiumId,
    title: row.title,
    body: row.body,
    audiences: row.audiences.map((audience) => ({
      scope: audience.scope as AudienceScope,
      targetId: audience.targetId ?? undefined,
    })),
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    publishedAt: row.publishedAt ?? undefined,
  });
}

// Publicado e com algum destino que cobre o usuário: condomínio, bloco, unidade ou ele mesmo.
function visibleTo(reach: AudienceReach): Prisma.CommunicationWhereInput {
  return {
    publishedAt: { not: null },
    audiences: {
      some: {
        OR: [
          { scope: 'CONDOMINIUM' },
          { scope: 'BLOCK', targetId: { in: reach.blockIds } },
          { scope: 'UNIT', targetId: { in: reach.unitIds } },
          { scope: 'USERS', targetId: reach.userId },
        ],
      },
    },
  };
}

@Injectable()
export class PrismaCommunicationRepository implements CommunicationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByIdForCondominium(id: string, condominiumId: string): Promise<Communication | null> {
    const row = await this.prisma.client().communication.findFirst({
      where: { id, condominiumId },
      include: { audiences: true },
    });
    return row ? toCommunication(row) : null;
  }

  async findPage(filter: CommunicationFilter, page: PageRequest): Promise<Page<Communication>> {
    const where: Prisma.CommunicationWhereInput = {
      condominiumId: filter.condominiumId,
      ...(filter.reach ? visibleTo(filter.reach) : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.client().communication.findMany({
        where,
        include: { audiences: true },
        orderBy: [{ createdAt: page.sort?.direction ?? 'desc' }, { id: 'asc' }],
        skip: pageOffset(page),
        take: page.limit,
      }),
      this.prisma.client().communication.count({ where }),
    ]);
    return toPage(rows.map(toCommunication), total, page);
  }

  async save(communication: Communication): Promise<void> {
    const data = {
      title: communication.title,
      body: communication.body,
      publishedAt: communication.publishedAt ?? null,
    };
    await this.prisma.runInTransaction(async () => {
      const tx = this.prisma.client();
      await tx.communication.upsert({
        where: { id: communication.id },
        create: {
          id: communication.id,
          condominiumId: communication.condominiumId,
          createdBy: communication.createdBy,
          createdAt: communication.createdAt,
          ...data,
        },
        update: data,
      });
      // Público é parte do aggregate: substituído junto, na mesma transação.
      await tx.communicationAudience.deleteMany({ where: { communicationId: communication.id } });
      await tx.communicationAudience.createMany({
        data: communication.audiences.map((audience) => ({
          communicationId: communication.id,
          scope: audience.scope,
          targetId: audience.targetId ?? null,
        })),
      });
    });
  }
}
