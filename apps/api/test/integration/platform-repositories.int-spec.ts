import type { ConfigService } from '@nestjs/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../src/core/config/env.validation';
import { PrismaService } from '../../src/core/database/prisma.service';
import { PrismaAuthorizationRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-authorization.repository';
import { Plan } from '../../src/modules/platform/domain/entities/plan';
import {
  Subscription,
  SubscriptionStatus,
} from '../../src/modules/platform/domain/entities/subscription';
import { Tenant, TenantStatus } from '../../src/modules/platform/domain/entities/tenant';
import {
  PlanNameTakenError,
  SubscriptionAlreadyOpenError,
} from '../../src/modules/platform/domain/errors';
import {
  PrismaPlanRepository,
  PrismaPlatformTenantRepository,
  PrismaSubscriptionRepository,
} from '../../src/modules/platform/infrastructure/prisma-platform.repositories';
import { PrismaTenantDirectory } from '../../src/modules/platform/infrastructure/prisma-tenant.directory';
import { TEST_DATABASE_URL, truncateAllTables } from './support/database';

const config = {
  get: () => TEST_DATABASE_URL,
} as unknown as ConfigService<EnvironmentVariables, true>;

const prisma = new PrismaService(config);
const tenants = new PrismaPlatformTenantRepository(prisma);
const plans = new PrismaPlanRepository(prisma);
const subscriptions = new PrismaSubscriptionRepository(prisma);
const directory = new PrismaTenantDirectory(prisma);
const authorization = new PrismaAuthorizationRepository(prisma);

const NOW = new Date('2026-09-30T12:00:00Z');
const NEXT_MONTH = new Date('2026-10-30T12:00:00Z');
const FIRST_PAGE = { page: 1, limit: 20 };

async function tenant(name: string): Promise<Tenant> {
  const created = Tenant.create({ name, now: NOW });
  await tenants.save(created);
  return created;
}

async function plan(name: string, price = '149.90'): Promise<Plan> {
  const created = Plan.create({ name, price, limits: { units: 80 }, now: NOW });
  await plans.save(created);
  return created;
}

function open(tenantId: string, planId: string): Subscription {
  return Subscription.start({
    tenantId,
    planId,
    status: SubscriptionStatus.Trialing,
    currentPeriodEnd: NEXT_MONTH,
    now: NOW,
  });
}

async function platformAdminIn(tenantId: string): Promise<void> {
  const person = await prisma.person.create({ data: { tenantId, fullName: 'Admin Plataforma' } });
  const user = await prisma.user.create({
    data: { tenantId, personId: person.id, email: 'admin@plataforma.io', status: 'ACTIVE' },
  });
  const role = await prisma.role.create({
    data: { name: 'platform-admin', isSystemDefault: true },
  });
  await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });
}

describe('plataforma no Postgres', () => {
  beforeEach(async () => {
    await truncateAllTables(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('guarda o preço sem ponto flutuante e os limites como vieram', async () => {
    const created = await plan('Essencial', '0.5');

    const found = await plans.findById(created.id);

    expect(found?.price.value).toBe('0.50');
    expect(found?.limits).toEqual({ units: 80 });
  });

  it('o índice único barra nome de plano repetido mesmo sem a checagem de aplicação', async () => {
    await plan('Essencial');

    await expect(plan('Essencial')).rejects.toBeInstanceOf(PlanNameTakenError);
  });

  it('o índice parcial barra a segunda assinatura aberta e libera depois do cancelamento', async () => {
    const aurora = await tenant('Aurora');
    const essencial = await plan('Essencial');
    const first = open(aurora.id, essencial.id);
    await subscriptions.save(first);

    await expect(subscriptions.save(open(aurora.id, essencial.id))).rejects.toBeInstanceOf(
      SubscriptionAlreadyOpenError,
    );

    first.update({ status: SubscriptionStatus.Cancelled }, NOW);
    await subscriptions.save(first);
    await expect(subscriptions.save(open(aurora.id, essencial.id))).resolves.toBeUndefined();
    expect((await subscriptions.findOpenByTenant(aurora.id))?.id).not.toBe(first.id);
  });

  it('lista só clientes, com condomínios e a assinatura aberta', async () => {
    const aurora = await tenant('Aurora');
    const boreal = await tenant('Boreal');
    const casa = await tenant('Casa da Plataforma');
    await platformAdminIn(casa.id);
    const essencial = await plan('Essencial');
    await subscriptions.save(open(aurora.id, essencial.id));
    await prisma.condominium.create({
      data: {
        tenantId: aurora.id,
        name: 'Residencial Aurora',
        legalName: 'Residencial Aurora LTDA',
        document: 'doc-aurora',
        address: {},
      },
    });
    boreal.update({ status: TenantStatus.Suspended }, NOW);
    await tenants.save(boreal);

    const page = await directory.findPage({}, FIRST_PAGE);
    const suspended = await directory.findPage({ status: TenantStatus.Suspended }, FIRST_PAGE);
    const detail = await directory.findOne(aurora.id);

    expect(page.data.map((overview) => overview.name)).toEqual(['Aurora', 'Boreal']);
    expect(page.data[0]).toMatchObject({
      condominiumCount: 1,
      subscription: { planName: 'Essencial', status: 'TRIALING' },
    });
    expect(page.data[1]?.subscription).toBeUndefined();
    expect(suspended.data.map((overview) => overview.name)).toEqual(['Boreal']);
    expect(detail?.condominiums.map((condominium) => condominium.name)).toEqual([
      'Residencial Aurora',
    ]);
    expect(await directory.findOne(casa.id)).toBeNull();
    expect(await tenants.holdsPlatformUsers(casa.id)).toBe(true);
    expect(await tenants.holdsPlatformUsers(aurora.id)).toBe(false);
  });

  it('tenant suspenso perde o acesso ao condomínio na hora (ADR-0021)', async () => {
    const aurora = await tenant('Aurora');
    const condominium = await prisma.condominium.create({
      data: {
        tenantId: aurora.id,
        name: 'Residencial Aurora',
        legalName: 'Residencial Aurora LTDA',
        document: 'doc-aurora',
        address: {},
      },
    });
    const person = await prisma.person.create({ data: { tenantId: aurora.id, fullName: 'Ana' } });
    const user = await prisma.user.create({
      data: { tenantId: aurora.id, personId: person.id, email: 'ana@aurora.io', status: 'ACTIVE' },
    });
    await prisma.condominiumMembership.create({
      data: { userId: user.id, condominiumId: condominium.id, status: 'ACTIVE' },
    });

    expect(await authorization.findCondominiumAccess(user.id, condominium.id)).not.toBeNull();

    aurora.update({ status: TenantStatus.Suspended }, NOW);
    await tenants.save(aurora);

    expect(await authorization.findCondominiumAccess(user.id, condominium.id)).toBeNull();
  });
});
