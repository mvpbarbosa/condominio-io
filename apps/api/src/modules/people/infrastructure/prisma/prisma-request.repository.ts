import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import { type Page, type PageRequest, pageOffset, toPage } from '../../../../core/pagination/page';
import type { Prisma } from '../../../../generated/prisma/client';
import type { RequestFilter, RequestRepository } from '../../application/ports/request.repository';
import type { Request } from '../../domain/entities/request';
import { toRequest } from '../persistence-mappers/people.mappers';

@Injectable()
export class PrismaRequestRepository implements RequestRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByIdForCondominium(id: string, condominiumId: string): Promise<Request | null> {
    const row = await this.prisma.client().request.findFirst({ where: { id, condominiumId } });
    return row ? toRequest(row) : null;
  }

  async findPage(filter: RequestFilter, page: PageRequest): Promise<Page<Request>> {
    const where: Prisma.RequestWhereInput = {
      condominiumId: filter.condominiumId,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.requestedByUserId ? { requestedByUserId: filter.requestedByUserId } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.client().request.findMany({
        where,
        orderBy: [{ createdAt: page.sort?.direction ?? 'desc' }, { id: 'asc' }],
        skip: pageOffset(page),
        take: page.limit,
      }),
      this.prisma.client().request.count({ where }),
    ]);

    return toPage(rows.map(toRequest), total, page);
  }

  async save(request: Request): Promise<void> {
    const data = {
      status: request.status,
      reviewedByUserId: request.reviewedByUserId ?? null,
      reviewedAt: request.reviewedAt ?? null,
    };

    await this.prisma.client().request.upsert({
      where: { id: request.id },
      create: {
        id: request.id,
        condominiumId: request.condominiumId,
        requestedByUserId: request.requestedByUserId,
        type: request.type,
        payload: { ...request.payload },
        createdAt: request.createdAt,
        ...data,
      },
      update: data,
    });
  }
}
