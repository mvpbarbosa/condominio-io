import type { ConfigService } from '@nestjs/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../src/core/config/env.validation';
import { PrismaService } from '../../src/core/database/prisma.service';
import {
  type Audience,
  AudienceScope,
  Communication,
} from '../../src/modules/communication/domain/entities/communication';
import { PrismaAudienceDirectory } from '../../src/modules/communication/infrastructure/prisma/prisma-audience.directory';
import { PrismaCommunicationRepository } from '../../src/modules/communication/infrastructure/prisma/prisma-communication.repository';
import { TEST_DATABASE_URL, truncateAllTables } from './support/database';

const config = {
  get: () => TEST_DATABASE_URL,
} as unknown as ConfigService<EnvironmentVariables, true>;

const prisma = new PrismaService(config);
const communications = new PrismaCommunicationRepository(prisma);
const audiences = new PrismaAudienceDirectory(prisma);

interface Context {
  condominiumId: string;
  blockId: string;
  unitInBlock: string;
  otherUnit: string;
  residentUserId: string;
  outsiderUserId: string;
  otherCondominiumUnit: string;
}

async function user(tenantId: string, label: string, condominiumId: string): Promise<string> {
  const person = await prisma.person.create({ data: { tenantId, fullName: `Pessoa ${label}` } });
  const created = await prisma.user.create({
    data: { tenantId, personId: person.id, email: `${label}@condominio.io`, status: 'ACTIVE' },
  });
  await prisma.condominiumMembership.create({
    data: { userId: created.id, condominiumId, status: 'ACTIVE' },
  });
  return created.id;
}

async function seed(): Promise<Context> {
  const tenant = await prisma.tenant.create({ data: { name: 'Tenant comunicados' } });
  const [condominium, otherCondominium] = await Promise.all(
    ['a', 'b'].map((label) =>
      prisma.condominium.create({
        data: {
          tenantId: tenant.id,
          name: `Residencial ${label}`,
          legalName: `Residencial ${label} LTDA`,
          document: `doc-com-${label}`,
          address: {},
        },
      }),
    ),
  );
  const block = await prisma.block.create({ data: { condominiumId: condominium.id, name: 'A' } });
  const unitInBlock = await prisma.unit.create({
    data: { condominiumId: condominium.id, blockId: block.id, identifier: '101' },
  });
  const otherUnit = await prisma.unit.create({
    data: { condominiumId: condominium.id, identifier: '900' },
  });
  const otherCondominiumUnit = await prisma.unit.create({
    data: { condominiumId: otherCondominium.id, identifier: '101' },
  });

  const residentUserId = await user(tenant.id, 'residente', condominium.id);
  const outsiderUserId = await user(tenant.id, 'sem-vinculo', condominium.id);
  const resident = await prisma.user.findUniqueOrThrow({ where: { id: residentUserId } });
  await prisma.personUnit.create({
    data: {
      personId: resident.personId,
      unitId: unitInBlock.id,
      relationType: 'RESIDENT',
      startDate: new Date('2026-01-01T00:00:00Z'),
    },
  });

  return {
    condominiumId: condominium.id,
    blockId: block.id,
    unitInBlock: unitInBlock.id,
    otherUnit: otherUnit.id,
    residentUserId,
    outsiderUserId,
    otherCondominiumUnit: otherCondominiumUnit.id,
  };
}

async function publish(
  context: Context,
  audienceList: Audience[],
  title: string,
  published = true,
) {
  const communication = Communication.draft({
    condominiumId: context.condominiumId,
    title,
    body: 'Texto do comunicado',
    audiences: audienceList,
    createdBy: context.outsiderUserId,
  });
  if (published) communication.publish(new Date());
  await communications.save(communication);
  return communication;
}

describe('comunicados no Postgres', () => {
  beforeEach(async () => {
    await truncateAllTables(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('calcula o alcance do usuário pelos vínculos abertos: unidade e bloco dela', async () => {
    const context = await seed();

    expect(await audiences.reachOf(context.residentUserId, context.condominiumId)).toEqual({
      userId: context.residentUserId,
      unitIds: [context.unitInBlock],
      blockIds: [context.blockId],
    });
    expect(await audiences.reachOf(context.outsiderUserId, context.condominiumId)).toEqual({
      userId: context.outsiderUserId,
      unitIds: [],
      blockIds: [],
    });
  });

  it('só aceita destinos do próprio condomínio', async () => {
    const context = await seed();

    expect(
      await audiences.targetsExist(context.condominiumId, [
        { scope: AudienceScope.Block, targetId: context.blockId },
        { scope: AudienceScope.Unit, targetId: context.otherUnit },
        { scope: AudienceScope.Users, targetId: context.residentUserId },
      ]),
    ).toBe(true);
    expect(
      await audiences.targetsExist(context.condominiumId, [
        { scope: AudienceScope.Unit, targetId: context.otherCondominiumUnit },
      ]),
    ).toBe(false);
  });

  it('lista para o morador só o publicado que o alcança; para quem administra, tudo', async () => {
    const context = await seed();
    await publish(context, [{ scope: AudienceScope.Condominium }], 'Para todos');
    await publish(context, [{ scope: AudienceScope.Block, targetId: context.blockId }], 'Bloco A');
    await publish(
      context,
      [{ scope: AudienceScope.Unit, targetId: context.otherUnit }],
      'Unidade 900',
    );
    await publish(
      context,
      [{ scope: AudienceScope.Users, targetId: context.residentUserId }],
      'Só para o morador',
    );
    await publish(context, [{ scope: AudienceScope.Condominium }], 'Rascunho', false);

    const reach = await audiences.reachOf(context.residentUserId, context.condominiumId);
    const forResident = await communications.findPage(
      { condominiumId: context.condominiumId, reach },
      { page: 1, limit: 20 },
    );
    const forAdmin = await communications.findPage(
      { condominiumId: context.condominiumId, reach: null },
      { page: 1, limit: 20 },
    );

    expect(forResident.data.map((item) => item.title).sort()).toEqual(
      ['Bloco A', 'Para todos', 'Só para o morador'].sort(),
    );
    expect(forAdmin.meta.total).toBe(5);
  });

  it('grava e recupera o público junto com o comunicado', async () => {
    const context = await seed();
    const created = await publish(
      context,
      [
        { scope: AudienceScope.Unit, targetId: context.unitInBlock },
        { scope: AudienceScope.Users, targetId: context.outsiderUserId },
      ],
      'Dois destinos',
    );

    const found = await communications.findByIdForCondominium(created.id, context.condominiumId);

    expect(found?.isPublished).toBe(true);
    expect(found?.audiences).toHaveLength(2);
    expect(
      await prisma.communicationAudience.count({ where: { communicationId: created.id } }),
    ).toBe(2);
  });
});
