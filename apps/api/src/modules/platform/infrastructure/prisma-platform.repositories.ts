import { Injectable } from '@nestjs/common';
import { isUniqueViolation } from '../../../core/database/postgres-errors';
import { PrismaService } from '../../../core/database/prisma.service';
import type { Prisma } from '../../../generated/prisma/client';
import type {
  PlanRepository,
  SubscriptionRepository,
  TenantRepository,
} from '../application/ports';
import { Plan } from '../domain/entities/plan';
import { Subscription, SubscriptionStatus } from '../domain/entities/subscription';
import { Tenant, type TenantStatus } from '../domain/entities/tenant';
import { PlanNameTakenError, SubscriptionAlreadyOpenError } from '../domain/errors';
import { Price } from '../domain/value-objects/price';

const PLAN_NAME_INDEX = 'plans_name_key';
const ONE_OPEN_SUBSCRIPTION_INDEX = 'subscriptions_one_open_per_tenant';

@Injectable()
export class PrismaPlatformTenantRepository implements TenantRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Tenant | null> {
    const row = await this.prisma.client().tenant.findUnique({ where: { id } });
    return row
      ? Tenant.restore(row.id, {
          name: row.name,
          status: row.status as TenantStatus,
          createdAt: row.createdAt,
        })
      : null;
  }

  async holdsPlatformUsers(id: string): Promise<boolean> {
    const count = await this.prisma.client().userRole.count({ where: { user: { tenantId: id } } });
    return count > 0;
  }

  async save(tenant: Tenant): Promise<void> {
    await this.prisma.client().tenant.upsert({
      where: { id: tenant.id },
      create: {
        id: tenant.id,
        name: tenant.name,
        status: tenant.status,
        createdAt: tenant.createdAt,
      },
      update: { name: tenant.name, status: tenant.status },
    });
  }
}

type PlanRow = Prisma.PlanGetPayload<object>;

function toPlan(row: PlanRow): Plan {
  return Plan.restore(row.id, {
    name: row.name,
    price: Price.create(row.price.toFixed(2)),
    limits: row.limits as Record<string, unknown>,
    createdAt: row.createdAt,
  });
}

@Injectable()
export class PrismaPlanRepository implements PlanRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Plan | null> {
    const row = await this.prisma.client().plan.findUnique({ where: { id } });
    return row ? toPlan(row) : null;
  }

  async findAll(): Promise<Plan[]> {
    const rows = await this.prisma.client().plan.findMany({ orderBy: { name: 'asc' } });
    return rows.map(toPlan);
  }

  async existsWithName(name: string, excludingId?: string): Promise<boolean> {
    const found = await this.prisma.client().plan.findFirst({
      where: { name, ...(excludingId ? { id: { not: excludingId } } : {}) },
      select: { id: true },
    });
    return found !== null;
  }

  async save(plan: Plan): Promise<void> {
    const data = {
      name: plan.name,
      price: plan.price.value,
      limits: plan.limits as Prisma.InputJsonObject,
    };
    try {
      await this.prisma.client().plan.upsert({
        where: { id: plan.id },
        create: { id: plan.id, createdAt: plan.createdAt, ...data },
        update: data,
      });
    } catch (error) {
      if (isUniqueViolation(error, PLAN_NAME_INDEX)) {
        throw new PlanNameTakenError();
      }
      throw error;
    }
  }
}

type SubscriptionRow = Prisma.SubscriptionGetPayload<object>;

function toSubscription(row: SubscriptionRow): Subscription {
  return Subscription.restore(row.id, {
    tenantId: row.tenantId,
    planId: row.planId,
    status: row.status as SubscriptionStatus,
    currentPeriodEnd: row.currentPeriodEnd,
    createdAt: row.createdAt,
  });
}

@Injectable()
export class PrismaSubscriptionRepository implements SubscriptionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Subscription | null> {
    const row = await this.prisma.client().subscription.findUnique({ where: { id } });
    return row ? toSubscription(row) : null;
  }

  async findOpenByTenant(tenantId: string): Promise<Subscription | null> {
    const row = await this.prisma.client().subscription.findFirst({
      where: { tenantId, status: { not: SubscriptionStatus.Cancelled } },
    });
    return row ? toSubscription(row) : null;
  }

  async save(subscription: Subscription): Promise<void> {
    const data = {
      planId: subscription.planId,
      status: subscription.status,
      currentPeriodEnd: subscription.currentPeriodEnd,
    };
    try {
      await this.prisma.client().subscription.upsert({
        where: { id: subscription.id },
        create: {
          id: subscription.id,
          tenantId: subscription.tenantId,
          createdAt: subscription.createdAt,
          ...data,
        },
        update: data,
      });
    } catch (error) {
      // O índice é a garantia contra duas assinaturas abertas criadas ao mesmo tempo (ADR-0021).
      if (isUniqueViolation(error, ONE_OPEN_SUBSCRIPTION_INDEX)) {
        throw new SubscriptionAlreadyOpenError();
      }
      throw error;
    }
  }
}
