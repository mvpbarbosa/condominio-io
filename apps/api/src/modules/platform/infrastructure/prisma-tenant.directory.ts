import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../core/database/prisma.service';
import { type Page, type PageRequest, pageOffset, toPage } from '../../../core/pagination/page';
import type { Prisma } from '../../../generated/prisma/client';
import type { TenantDetail, TenantDirectory, TenantOverview } from '../application/ports';
import type { SubscriptionStatus } from '../domain/entities/subscription';
import type { TenantStatus } from '../domain/entities/tenant';

// A casa da administração não é cliente e não aparece para a plataforma como tenant (RN-071).
const CUSTOMER_TENANT: Prisma.TenantWhereInput = {
  users: { none: { globalRoles: { some: {} } } },
};

const OVERVIEW_INCLUDE = {
  _count: { select: { condominiums: true } },
  subscriptions: {
    where: { status: { not: 'CANCELLED' } },
    include: { plan: { select: { name: true } } },
    take: 1,
  },
} satisfies Prisma.TenantInclude;

type OverviewRow = Prisma.TenantGetPayload<{ include: typeof OVERVIEW_INCLUDE }>;

function toOverview(row: OverviewRow): TenantOverview {
  const open = row.subscriptions[0];
  return {
    id: row.id,
    name: row.name,
    status: row.status as TenantStatus,
    createdAt: row.createdAt,
    condominiumCount: row._count.condominiums,
    subscription: open
      ? {
          id: open.id,
          planId: open.planId,
          planName: open.plan.name,
          status: open.status as SubscriptionStatus,
          currentPeriodEnd: open.currentPeriodEnd,
        }
      : undefined,
  };
}

@Injectable()
export class PrismaTenantDirectory implements TenantDirectory {
  constructor(private readonly prisma: PrismaService) {}

  async findPage(
    filter: { status?: TenantStatus },
    page: PageRequest,
  ): Promise<Page<TenantOverview>> {
    const where: Prisma.TenantWhereInput = {
      ...CUSTOMER_TENANT,
      ...(filter.status ? { status: filter.status } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.client().tenant.findMany({
        where,
        include: OVERVIEW_INCLUDE,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: pageOffset(page),
        take: page.limit,
      }),
      this.prisma.client().tenant.count({ where }),
    ]);
    return toPage(rows.map(toOverview), total, page);
  }

  async findOne(id: string): Promise<TenantDetail | null> {
    const row = await this.prisma.client().tenant.findFirst({
      where: { id, ...CUSTOMER_TENANT },
      include: {
        ...OVERVIEW_INCLUDE,
        condominiums: { select: { id: true, name: true, status: true }, orderBy: { name: 'asc' } },
      },
    });
    return row ? { ...toOverview(row), condominiums: row.condominiums } : null;
  }
}
