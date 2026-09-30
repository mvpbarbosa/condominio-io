import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../core/database/prisma.service';
import { type Page, type PageRequest, pageOffset, toPage } from '../../../core/pagination/page';
import type { Prisma } from '../../../generated/prisma/client';
import type { AuditEntry, AuditFilter, AuditRecord, AuditRepository } from '../application/audit';

function asObject(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}

@Injectable()
export class PrismaAuditRepository implements AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  async append(entry: AuditEntry): Promise<void> {
    await this.prisma.client().auditLog.create({
      data: {
        tenantId: entry.tenantId,
        condominiumId: entry.condominiumId ?? null,
        actorUserId: entry.actorUserId ?? null,
        action: entry.action,
        resource: entry.resource,
        resourceId: entry.resourceId,
        before: (entry.before as Prisma.InputJsonObject | undefined) ?? undefined,
        after: (entry.after as Prisma.InputJsonObject | undefined) ?? undefined,
        requestId: entry.requestId,
        createdAt: entry.createdAt,
      },
    });
  }

  async findPage(filter: AuditFilter, page: PageRequest): Promise<Page<AuditRecord>> {
    const where: Prisma.AuditLogWhereInput = {
      condominiumId: filter.condominiumId,
      ...(filter.resource ? { resource: filter.resource } : {}),
      ...(filter.resourceId ? { resourceId: filter.resourceId } : {}),
      ...(filter.actorUserId ? { actorUserId: filter.actorUserId } : {}),
      ...(filter.from || filter.to
        ? {
            createdAt: {
              ...(filter.from ? { gte: filter.from } : {}),
              ...(filter.to ? { lt: filter.to } : {}),
            },
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.client().auditLog.findMany({
        where,
        include: { actor: { select: { person: { select: { fullName: true } } } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: pageOffset(page),
        take: page.limit,
      }),
      this.prisma.client().auditLog.count({ where }),
    ]);

    return toPage(
      rows.map((row): AuditRecord => ({
        id: row.id,
        tenantId: row.tenantId,
        condominiumId: row.condominiumId ?? undefined,
        actorUserId: row.actorUserId ?? undefined,
        actorName: row.actor?.person.fullName,
        action: row.action,
        resource: row.resource,
        resourceId: row.resourceId,
        before: asObject(row.before),
        after: asObject(row.after),
        requestId: row.requestId,
        createdAt: row.createdAt,
      })),
      total,
      page,
    );
  }
}
