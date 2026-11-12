import type { ConfigService } from '@nestjs/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../src/core/config/env.validation';
import { PrismaService } from '../../src/core/database/prisma.service';
import { PrismaAuthorizationRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-authorization.repository';
import { Space } from '../../src/modules/space/domain/entities/space';
import {
  ReservationMode,
  type SpaceRules,
} from '../../src/modules/space/domain/value-objects/space-rules';
import { PrismaReservationOccupancy } from '../../src/modules/space/infrastructure/prisma/prisma-reservation-occupancy';
import { PrismaSpaceRepository } from '../../src/modules/space/infrastructure/prisma/prisma-space.repository';
import { DateRange } from '../../src/shared/domain/value-objects/date-range';
import { TEST_DATABASE_URL, truncateAllTables } from './support/database';

const config = {
  get: () => TEST_DATABASE_URL,
} as unknown as ConfigService<EnvironmentVariables, true>;

const prisma = new PrismaService(config);
const spaces = new PrismaSpaceRepository(prisma);
const occupancy = new PrismaReservationOccupancy(prisma);
const authorization = new PrismaAuthorizationRepository(prisma);

const RULES: SpaceRules = {
  capacity: 40,
  guestLimit: 30,
  approvalRequired: true,
  reservationMode: ReservationMode.Fixed,
  reservationDuration: 240,
  minimumAdvance: 60,
  maximumAdvance: 86_400,
  cancellationPolicy: { allowCancellation: true, minimumCancellationAdvance: 1440 },
  reservationLimit: 2,
  fee: '150.50',
};

const FUTURE_DAY = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);

interface Context {
  tenantId: string;
  condominiumId: string;
  unitId: string;
  userId: string;
}

async function seed(label: string, timezone?: string): Promise<Context> {
  const tenant = await prisma.tenant.create({ data: { name: `Tenant ${label}` } });
  const condominium = await prisma.condominium.create({
    data: {
      tenantId: tenant.id,
      name: `Residencial ${label}`,
      legalName: `Residencial ${label} LTDA`,
      document: `doc-${label}`,
      address: {},
      ...(timezone ? { timezone } : {}),
    },
  });
  const unit = await prisma.unit.create({
    data: { condominiumId: condominium.id, identifier: '101' },
  });
  const person = await prisma.person.create({
    data: { tenantId: tenant.id, fullName: `Morador ${label}` },
  });
  const user = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      personId: person.id,
      email: `morador-${label}@condominio.io`,
      status: 'ACTIVE',
    },
  });
  await prisma.condominiumMembership.create({
    data: { userId: user.id, condominiumId: condominium.id, status: 'ACTIVE' },
  });
  return { tenantId: tenant.id, condominiumId: condominium.id, unitId: unit.id, userId: user.id };
}

function hall(condominiumId: string, name = 'Salão de Festas'): Space {
  const space = Space.create({ condominiumId, name, type: 'party_hall', rules: RULES });
  space.replaceSchedule([
    { weekday: 6, startTime: '10:00', endTime: '14:00' },
    { weekday: 6, startTime: '16:00', endTime: '22:00' },
  ]);
  return space;
}

describe('espaços no Postgres', () => {
  beforeEach(async () => {
    await truncateAllTables(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('grava e recupera o aggregate com regras, grade, exceção e bloqueio', async () => {
    const context = await seed('a');
    const space = hall(context.condominiumId);
    space.setException({ date: FUTURE_DAY, isClosed: false, startTime: '09:00', endTime: '12:00' });
    const startAt = new Date(`${FUTURE_DAY}T13:00:00Z`);
    space.block({
      startAt,
      endAt: new Date(`${FUTURE_DAY}T15:00:00Z`),
      reason: 'Manutenção',
      createdBy: context.userId,
      now: new Date(),
    });
    await spaces.save(space);

    const found = await spaces.findByIdForCondominium(space.id, context.condominiumId);

    expect(found?.rules).toEqual(RULES);
    expect(found?.schedule.map((entry) => [entry.weekday, entry.range.startTime])).toEqual([
      [6, '10:00'],
      [6, '16:00'],
    ]);
    expect(found?.exceptions.map((item) => [item.date, item.range?.startTime])).toEqual([
      [FUTURE_DAY, '09:00'],
    ]);
    expect(found?.blocks[0].range.startAt).toEqual(startAt);
  });

  it('grava o dia inteiro sem duração e a faixa que passa da meia-noite', async () => {
    const context = await seed('dia-inteiro');
    const space = Space.create({
      condominiumId: context.condominiumId,
      name: 'Salão da noite',
      type: 'party_hall',
      rules: { ...RULES, reservationMode: ReservationMode.FullPeriod },
    });
    space.replaceSchedule([{ weekday: 6, startTime: '12:00', endTime: '02:00' }]);
    await spaces.save(space);

    const found = await spaces.findByIdForCondominium(space.id, context.condominiumId);

    expect(found?.rules.reservationMode).toBe(ReservationMode.FullPeriod);
    expect(found?.rules.reservationDuration).toBeUndefined();
    expect(found?.schedule[0].range.crossesMidnight).toBe(true);
    expect(found?.schedule[0].range.endTime).toBe('02:00');
    const row = await prisma.space.findUniqueOrThrow({ where: { id: space.id } });
    expect(row.reservationDuration).toBeNull();
  });

  it('o banco amarra o modo à duração: bloco com duração, dia inteiro sem', async () => {
    const context = await seed('modo');
    const base = {
      condominiumId: context.condominiumId,
      type: 'court',
      capacity: 10,
      guestLimit: 0,
      minimumAdvance: 0,
      maximumAdvance: 60,
    };

    await expect(
      prisma.space.create({
        data: { ...base, name: 'Sem duração', reservationMode: 'FIXED', reservationDuration: null },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.space.create({
        data: {
          ...base,
          name: 'Com duração',
          reservationMode: 'FULL_PERIOD',
          reservationDuration: 60,
        },
      }),
    ).rejects.toThrow();
  });

  it('substitui a grade e atualiza a exceção do mesmo dia sem duplicar', async () => {
    const context = await seed('b');
    const space = hall(context.condominiumId);
    space.setException({ date: FUTURE_DAY, isClosed: true });
    await spaces.save(space);

    const loaded = await spaces.findByIdForCondominium(space.id, context.condominiumId);
    loaded?.replaceSchedule([{ weekday: 0, startTime: '08:00', endTime: '12:00' }]);
    loaded?.setException({
      date: FUTURE_DAY,
      isClosed: false,
      startTime: '10:00',
      endTime: '11:00',
    });
    if (loaded) await spaces.save(loaded);

    expect(await prisma.spaceSchedule.count({ where: { spaceId: space.id } })).toBe(1);
    const exceptions = await prisma.spaceScheduleException.findMany({
      where: { spaceId: space.id },
    });
    expect(exceptions).toHaveLength(1);
    expect(exceptions[0].isClosed).toBe(false);
  });

  it('isola espaço por condomínio e compara nome sem diferenciar maiúsculas', async () => {
    const first = await seed('c');
    const second = await seed('d');
    const space = hall(first.condominiumId);
    await spaces.save(space);

    expect(await spaces.findByIdForCondominium(space.id, second.condominiumId)).toBeNull();
    expect(await spaces.existsWithName(first.condominiumId, 'SALÃO DE FESTAS')).toBe(true);
    expect(await spaces.existsWithName(first.condominiumId, 'salão de festas', space.id)).toBe(
      false,
    );
    expect(await spaces.existsWithName(second.condominiumId, 'Salão de Festas')).toBe(false);
  });

  it('pagina espaços em ordem de nome', async () => {
    const context = await seed('e');
    for (const name of ['Quadra', 'Churrasqueira', 'Salão']) {
      await spaces.save(hall(context.condominiumId, name));
    }

    const page = await spaces.findPage(
      { condominiumId: context.condominiumId },
      { page: 1, limit: 2 },
    );

    expect(page.data.map((space) => space.name)).toEqual(['Churrasqueira', 'Quadra']);
    expect(page.meta.total).toBe(3);
  });

  it('enxerga como ocupado só reserva PENDING ou CONFIRMED que cruza a janela', async () => {
    const context = await seed('f');
    const space = hall(context.condominiumId);
    await spaces.save(space);
    const reserve = (start: string, end: string, status: 'PENDING' | 'CONFIRMED' | 'CANCELLED') =>
      prisma.reservation.create({
        data: {
          condominiumId: context.condominiumId,
          spaceId: space.id,
          unitId: context.unitId,
          requestedByUserId: context.userId,
          status,
          startAt: new Date(`${FUTURE_DAY}T${start}:00Z`),
          endAt: new Date(`${FUTURE_DAY}T${end}:00Z`),
        },
      });
    await reserve('13:00', '15:00', 'CONFIRMED');
    await reserve('15:00', '16:00', 'PENDING');
    await reserve('16:00', '18:00', 'CANCELLED');
    await reserve('22:00', '23:00', 'CONFIRMED');

    const occupied = await occupancy.findOccupied(
      space.id,
      DateRange.create(new Date(`${FUTURE_DAY}T12:00:00Z`), new Date(`${FUTURE_DAY}T21:00:00Z`)),
    );

    expect(occupied.map((range) => range.startAt.toISOString().slice(11, 16))).toEqual([
      '13:00',
      '15:00',
    ]);
  });

  it('entrega o fuso do condomínio no contexto de autorização', async () => {
    const saoPaulo = await seed('g');
    const manaus = await seed('h', 'America/Manaus');

    const first = await authorization.findCondominiumAccess(
      saoPaulo.userId,
      saoPaulo.condominiumId,
    );
    const second = await authorization.findCondominiumAccess(manaus.userId, manaus.condominiumId);

    expect(first?.timezone).toBe('America/Sao_Paulo');
    expect(second?.timezone).toBe('America/Manaus');
  });
});
