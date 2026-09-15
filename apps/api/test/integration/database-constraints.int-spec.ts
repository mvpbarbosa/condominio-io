import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { ReservationStatus } from '../../src/generated/prisma/enums';
import { createTestPrisma, truncateAllTables } from './support/database';

const prisma: PrismaClient = createTestPrisma();

interface SpaceContext {
  tenantId: string;
  condominiumId: string;
  unitId: string;
  userId: string;
  spaceId: string;
  otherSpaceId: string;
}

async function createSpaceContext(label: string): Promise<SpaceContext> {
  const tenant = await prisma.tenant.create({ data: { name: `Tenant ${label}` } });
  const condominium = await prisma.condominium.create({
    data: {
      tenantId: tenant.id,
      name: `Residencial ${label}`,
      legalName: `Residencial ${label} LTDA`,
      document: `doc-${label}`,
      address: {},
    },
  });
  const unit = await prisma.unit.create({
    data: { condominiumId: condominium.id, identifier: '101' },
  });
  const person = await prisma.person.create({
    data: { tenantId: tenant.id, fullName: `Morador ${label}` },
  });
  const user = await prisma.user.create({
    data: { tenantId: tenant.id, personId: person.id, email: `morador-${label}@example.com` },
  });
  const spaceData = {
    condominiumId: condominium.id,
    type: 'party_hall',
    capacity: 50,
    guestLimit: 40,
    reservationDuration: 240,
    minimumAdvance: 60,
    maximumAdvance: 43_200,
  };
  const space = await prisma.space.create({ data: { ...spaceData, name: 'Salão de festas' } });
  const otherSpace = await prisma.space.create({ data: { ...spaceData, name: 'Churrasqueira' } });

  return {
    tenantId: tenant.id,
    condominiumId: condominium.id,
    unitId: unit.id,
    userId: user.id,
    spaceId: space.id,
    otherSpaceId: otherSpace.id,
  };
}

function reserve(
  ctx: SpaceContext,
  period: { startAt: string; endAt: string },
  options: { spaceId?: string; status?: ReservationStatus } = {},
) {
  return prisma.reservation.create({
    data: {
      condominiumId: ctx.condominiumId,
      unitId: ctx.unitId,
      requestedByUserId: ctx.userId,
      spaceId: options.spaceId ?? ctx.spaceId,
      status: options.status ?? ReservationStatus.PENDING,
      startAt: new Date(period.startAt),
      endAt: new Date(period.endAt),
    },
  });
}

const EVENING = { startAt: '2026-10-10T18:00:00Z', endAt: '2026-10-10T22:00:00Z' };
const OVERLAPPING = { startAt: '2026-10-10T21:00:00Z', endAt: '2026-10-10T23:00:00Z' };
const RIGHT_AFTER = { startAt: '2026-10-10T22:00:00Z', endAt: '2026-10-11T01:00:00Z' };

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await truncateAllTables(prisma);
});

describe('reservations_no_overlap (EXCLUDE constraint)', () => {
  it('rejeita reserva PENDING sobreposta a outra PENDING no mesmo espaço', async () => {
    const ctx = await createSpaceContext('a');
    await reserve(ctx, EVENING);

    await expect(reserve(ctx, OVERLAPPING)).rejects.toThrow(/reservations_no_overlap/);
  });

  it('rejeita reserva sobreposta a uma CONFIRMED', async () => {
    const ctx = await createSpaceContext('a');
    await reserve(ctx, EVENING, { status: ReservationStatus.CONFIRMED });

    await expect(reserve(ctx, OVERLAPPING)).rejects.toThrow(/reservations_no_overlap/);
  });

  it('permite reservas encostadas (intervalo semiaberto)', async () => {
    const ctx = await createSpaceContext('a');
    await reserve(ctx, EVENING);

    await expect(reserve(ctx, RIGHT_AFTER)).resolves.toMatchObject({ spaceId: ctx.spaceId });
  });

  it('permite sobreposição em espaços diferentes', async () => {
    const ctx = await createSpaceContext('a');
    await reserve(ctx, EVENING);

    await expect(reserve(ctx, OVERLAPPING, { spaceId: ctx.otherSpaceId })).resolves.toBeDefined();
  });

  it.each([
    ReservationStatus.CANCELLED,
    ReservationStatus.EXPIRED,
    ReservationStatus.REJECTED,
    ReservationStatus.COMPLETED,
  ])('libera o horário quando a reserva existente está %s', async (status) => {
    const ctx = await createSpaceContext('a');
    await reserve(ctx, EVENING, { status });

    await expect(reserve(ctx, OVERLAPPING)).resolves.toBeDefined();
  });

  it('rejeita reativar uma reserva cancelada que conflita com outra ativa', async () => {
    const ctx = await createSpaceContext('a');
    const cancelled = await reserve(ctx, EVENING, { status: ReservationStatus.CANCELLED });
    await reserve(ctx, OVERLAPPING);

    await expect(
      prisma.reservation.update({
        where: { id: cancelled.id },
        data: { status: ReservationStatus.PENDING },
      }),
    ).rejects.toThrow(/reservations_no_overlap/);
  });

  it('sob concorrência, apenas uma de duas reservas sobrepostas é persistida', async () => {
    const ctx = await createSpaceContext('a');

    const results = await Promise.allSettled([reserve(ctx, EVENING), reserve(ctx, OVERLAPPING)]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
    expect(await prisma.reservation.count({ where: { spaceId: ctx.spaceId } })).toBe(1);
  });
});

describe('reservations_period_valid (CHECK constraint)', () => {
  it('rejeita reserva com fim igual ou anterior ao início', async () => {
    const ctx = await createSpaceContext('a');

    await expect(
      reserve(ctx, { startAt: '2026-10-10T22:00:00Z', endAt: '2026-10-10T18:00:00Z' }),
    ).rejects.toThrow();
    await expect(
      reserve(ctx, { startAt: '2026-10-10T22:00:00Z', endAt: '2026-10-10T22:00:00Z' }),
    ).rejects.toThrow(/reservations_period_valid/);
  });
});

describe('índices únicos com NULLS NOT DISTINCT', () => {
  it('rejeita duas unidades com o mesmo identificador sem bloco no mesmo condomínio', async () => {
    const ctx = await createSpaceContext('a'); // já cria a unidade "101" sem bloco

    await expect(
      prisma.unit.create({ data: { condominiumId: ctx.condominiumId, identifier: '101' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('permite o mesmo identificador em blocos diferentes', async () => {
    const ctx = await createSpaceContext('a');
    const blockA = await prisma.block.create({
      data: { condominiumId: ctx.condominiumId, name: 'A' },
    });
    const blockB = await prisma.block.create({
      data: { condominiumId: ctx.condominiumId, name: 'B' },
    });
    await prisma.unit.create({
      data: { condominiumId: ctx.condominiumId, blockId: blockA.id, identifier: '101' },
    });

    await expect(
      prisma.unit.create({
        data: { condominiumId: ctx.condominiumId, blockId: blockB.id, identifier: '101' },
      }),
    ).resolves.toBeDefined();
  });

  it('rejeita duas roles globais com o mesmo nome', async () => {
    await prisma.role.create({ data: { name: 'platform-support' } });

    await expect(prisma.role.create({ data: { name: 'platform-support' } })).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  it('permite o mesmo nome de role em condomínios diferentes', async () => {
    const tenantA = await createSpaceContext('a');
    const tenantB = await createSpaceContext('b');
    await prisma.role.create({ data: { condominiumId: tenantA.condominiumId, name: 'síndico' } });

    await expect(
      prisma.role.create({ data: { condominiumId: tenantB.condominiumId, name: 'síndico' } }),
    ).resolves.toBeDefined();
  });
});

describe('people.cpf_hash (único por tenant)', () => {
  it('rejeita o mesmo cpfHash duas vezes no mesmo tenant', async () => {
    const ctx = await createSpaceContext('a');
    await prisma.person.create({
      data: { tenantId: ctx.tenantId, fullName: 'Pessoa 1', cpfHash: 'hmac-1' },
    });

    await expect(
      prisma.person.create({
        data: { tenantId: ctx.tenantId, fullName: 'Pessoa 2', cpfHash: 'hmac-1' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('permite o mesmo cpfHash em tenants diferentes (sem vazamento cross-tenant)', async () => {
    const tenantA = await createSpaceContext('a');
    const tenantB = await createSpaceContext('b');
    await prisma.person.create({
      data: { tenantId: tenantA.tenantId, fullName: 'Pessoa A', cpfHash: 'hmac-1' },
    });

    await expect(
      prisma.person.create({
        data: { tenantId: tenantB.tenantId, fullName: 'Pessoa B', cpfHash: 'hmac-1' },
      }),
    ).resolves.toBeDefined();
  });

  it('permite várias pessoas sem CPF no mesmo tenant', async () => {
    const ctx = await createSpaceContext('a');
    await prisma.person.create({ data: { tenantId: ctx.tenantId, fullName: 'Dependente 1' } });

    await expect(
      prisma.person.create({ data: { tenantId: ctx.tenantId, fullName: 'Dependente 2' } }),
    ).resolves.toBeDefined();
  });
});
