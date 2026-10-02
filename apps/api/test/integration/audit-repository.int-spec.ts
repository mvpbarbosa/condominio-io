import type { ConfigService } from '@nestjs/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../src/core/config/env.validation';
import { PrismaService } from '../../src/core/database/prisma.service';
import type { AuditEntry } from '../../src/modules/audit/application/audit';
import { PrismaAuditRepository } from '../../src/modules/audit/infrastructure/prisma-audit.repository';
import { TEST_DATABASE_URL, truncateAllTables } from './support/database';

const config = {
  get: () => TEST_DATABASE_URL,
} as unknown as ConfigService<EnvironmentVariables, true>;

const prisma = new PrismaService(config);
const audit = new PrismaAuditRepository(prisma);

const RESERVATION_ID = '11111111-1111-4111-8111-111111111111';
const ROLE_ID = '22222222-2222-4222-8222-222222222222';
const FIRST_PAGE = { page: 1, limit: 20 };

interface Context {
  tenantId: string;
  condominiumId: string;
  otherCondominiumId: string;
  sindicoId: string;
  moradorId: string;
}

async function seed(): Promise<Context> {
  const tenant = await prisma.tenant.create({ data: { name: 'Tenant auditoria' } });
  const condominium = (label: string) =>
    prisma.condominium.create({
      data: {
        tenantId: tenant.id,
        name: `Residencial ${label}`,
        legalName: `Residencial ${label} LTDA`,
        document: `doc-${label}`,
        address: {},
      },
    });
  const user = async (label: string) => {
    const person = await prisma.person.create({
      data: { tenantId: tenant.id, fullName: `Pessoa ${label}` },
    });
    return prisma.user.create({
      data: {
        tenantId: tenant.id,
        personId: person.id,
        email: `${label}@condominio.io`,
        status: 'ACTIVE',
      },
    });
  };
  return {
    tenantId: tenant.id,
    condominiumId: (await condominium('auditado')).id,
    otherCondominiumId: (await condominium('vizinho')).id,
    sindicoId: (await user('sindico')).id,
    moradorId: (await user('morador')).id,
  };
}

function entry(context: Context, overrides: Partial<AuditEntry>): AuditEntry {
  return {
    tenantId: context.tenantId,
    condominiumId: context.condominiumId,
    action: 'reservation.created',
    resource: 'reservation',
    resourceId: RESERVATION_ID,
    requestId: 'req-1',
    createdAt: new Date('2026-09-29T12:00:00Z'),
    ...overrides,
  };
}

describe('trilha de auditoria no Postgres', () => {
  let context: Context;

  beforeEach(async () => {
    await truncateAllTables(prisma);
    context = await seed();
    await audit.append(
      entry(context, {
        actorUserId: context.moradorId,
        after: { status: 'PENDING' },
      }),
    );
    await audit.append(
      entry(context, {
        actorUserId: context.sindicoId,
        action: 'identity.role.permissions-changed',
        resource: 'role',
        resourceId: ROLE_ID,
        before: { permissions: ['space.read'] },
        after: { permissions: ['reservation.read', 'space.read'] },
        requestId: 'req-2',
        createdAt: new Date('2026-09-29T13:00:00Z'),
      }),
    );
    await audit.append(
      entry(context, {
        action: 'reservation.expired',
        after: { status: 'EXPIRED' },
        requestId: 'job:expire-pending:7',
        createdAt: new Date('2026-09-29T14:00:00Z'),
      }),
    );
    await audit.append(
      entry(context, {
        condominiumId: context.otherCondominiumId,
        actorUserId: context.sindicoId,
        resourceId: '33333333-3333-4333-8333-333333333333',
      }),
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('lista só o condomínio pedido, da ação mais recente para a mais antiga', async () => {
    const page = await audit.findPage({ condominiumId: context.condominiumId }, FIRST_PAGE);

    expect(page.data.map((record) => record.action)).toEqual([
      'reservation.expired',
      'identity.role.permissions-changed',
      'reservation.created',
    ]);
    expect(page.meta.total).toBe(3);
  });

  it('guarda antes e depois como objetos e ação de job sem ator', async () => {
    const page = await audit.findPage({ condominiumId: context.condominiumId }, FIRST_PAGE);
    const [expired, permissions] = page.data;

    expect(permissions).toMatchObject({
      actorUserId: context.sindicoId,
      actorName: 'Pessoa sindico',
      before: { permissions: ['space.read'] },
      after: { permissions: ['reservation.read', 'space.read'] },
      requestId: 'req-2',
    });
    expect(expired?.actorUserId).toBeUndefined();
    expect(expired?.actorName).toBeUndefined();
    expect(expired?.before).toBeUndefined();
    expect(expired?.requestId).toBe('job:expire-pending:7');
  });

  it('filtra por recurso, ator e período semiaberto', async () => {
    const byResource = await audit.findPage(
      { condominiumId: context.condominiumId, resourceId: RESERVATION_ID },
      FIRST_PAGE,
    );
    const byActor = await audit.findPage(
      { condominiumId: context.condominiumId, actorUserId: context.sindicoId },
      FIRST_PAGE,
    );
    const byPeriod = await audit.findPage(
      {
        condominiumId: context.condominiumId,
        from: new Date('2026-09-29T13:00:00Z'),
        to: new Date('2026-09-29T14:00:00Z'),
      },
      FIRST_PAGE,
    );

    expect(byResource.data.map((record) => record.action)).toEqual([
      'reservation.expired',
      'reservation.created',
    ]);
    expect(byActor.data.map((record) => record.resource)).toEqual(['role']);
    expect(byPeriod.data.map((record) => record.requestId)).toEqual(['req-2']);
  });

  it('pagina mantendo o total', async () => {
    const second = await audit.findPage(
      { condominiumId: context.condominiumId },
      { page: 2, limit: 2 },
    );

    expect(second.data.map((record) => record.action)).toEqual(['reservation.created']);
    expect(second.meta.total).toBe(3);
  });
});
