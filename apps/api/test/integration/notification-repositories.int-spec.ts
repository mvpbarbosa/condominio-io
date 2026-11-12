import type { ConfigService } from '@nestjs/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../src/core/config/env.validation';
import { PrismaService } from '../../src/core/database/prisma.service';
import { FixedClock } from '../../src/modules/identity/application/use-cases/identity.fixtures';
import { ALL_PERMISSION_KEYS, PERMISSIONS } from '../../src/modules/identity/domain/permissions';
import {
  FanOutNotificationUseCase,
  MarkResourceNotificationsReadUseCase,
} from '../../src/modules/notification/application/notification.use-cases';
import { NotificationType } from '../../src/modules/notification/domain/notification';
import { PrismaNotificationRepository } from '../../src/modules/notification/infrastructure/prisma-notification.repository';
import { PrismaRecipientDirectory } from '../../src/modules/notification/infrastructure/prisma-recipient.directory';
import { TEST_DATABASE_URL, truncateAllTables } from './support/database';

const config = {
  get: () => TEST_DATABASE_URL,
} as unknown as ConfigService<EnvironmentVariables, true>;

const prisma = new PrismaService(config);
const repository = new PrismaNotificationRepository(prisma);
const recipients = new PrismaRecipientDirectory(prisma);
const fanOut = new FanOutNotificationUseCase(
  repository,
  recipients,
  new FixedClock(new Date('2026-09-29T12:00:00Z')),
);

interface Context {
  tenantId: string;
  condominiumId: string;
  blockId: string;
  unitId: string;
  approverId: string;
  residentId: string;
  neighborId: string;
  formerMemberId: string;
}

async function member(
  tenantId: string,
  condominiumId: string,
  label: string,
  status: 'ACTIVE' | 'SUSPENDED' = 'ACTIVE',
) {
  const person = await prisma.person.create({ data: { tenantId, fullName: `Pessoa ${label}` } });
  const user = await prisma.user.create({
    data: { tenantId, personId: person.id, email: `${label}@condominio.io`, status: 'ACTIVE' },
  });
  const membership = await prisma.condominiumMembership.create({
    data: { userId: user.id, condominiumId, status },
  });
  return { userId: user.id, personId: person.id, membershipId: membership.id };
}

async function seed(): Promise<Context> {
  await prisma.permission.createMany({
    data: ALL_PERMISSION_KEYS.map((key) => ({ key })),
    skipDuplicates: true,
  });
  const tenant = await prisma.tenant.create({ data: { name: 'Tenant notificações' } });
  const condominium = await prisma.condominium.create({
    data: {
      tenantId: tenant.id,
      name: 'Residencial Notificações',
      legalName: 'Residencial Notificações LTDA',
      document: 'doc-notif',
      address: {},
    },
  });
  const block = await prisma.block.create({ data: { condominiumId: condominium.id, name: 'A' } });
  const unit = await prisma.unit.create({
    data: { condominiumId: condominium.id, blockId: block.id, identifier: '101' },
  });

  const approver = await member(tenant.id, condominium.id, 'aprovador');
  const role = await prisma.role.create({ data: { condominiumId: condominium.id, name: 'admin' } });
  const approve = await prisma.permission.findUniqueOrThrow({
    where: { key: PERMISSIONS.reservationApprove },
  });
  await prisma.rolePermission.create({ data: { roleId: role.id, permissionId: approve.id } });
  await prisma.membershipRole.create({
    data: { membershipId: approver.membershipId, roleId: role.id },
  });

  const resident = await member(tenant.id, condominium.id, 'morador');
  await prisma.personUnit.create({
    data: {
      personId: resident.personId,
      unitId: unit.id,
      relationType: 'RESIDENT',
      startDate: new Date('2026-01-01T00:00:00Z'),
    },
  });
  const neighbor = await member(tenant.id, condominium.id, 'vizinho');
  const former = await member(tenant.id, condominium.id, 'ex-morador', 'SUSPENDED');
  await prisma.personUnit.create({
    data: {
      personId: former.personId,
      unitId: unit.id,
      relationType: 'RESIDENT',
      startDate: new Date('2025-01-01T00:00:00Z'),
    },
  });

  return {
    tenantId: tenant.id,
    condominiumId: condominium.id,
    blockId: block.id,
    unitId: unit.id,
    approverId: approver.userId,
    residentId: resident.userId,
    neighborId: neighbor.userId,
    formerMemberId: former.userId,
  };
}

async function communication(context: Context, scope: string, targetId: string | null) {
  const created = await prisma.communication.create({
    data: {
      condominiumId: context.condominiumId,
      title: 'Aviso',
      body: 'Texto',
      createdBy: context.approverId,
      publishedAt: new Date(),
      audiences: { create: [{ scope: scope as 'UNIT', targetId }] },
    },
  });
  return created.id;
}

describe('notificações no Postgres', () => {
  beforeEach(async () => {
    await truncateAllTables(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('comunicado por unidade notifica quem mora nela, nunca membro suspenso nem o autor', async () => {
    const context = await seed();
    const communicationId = await communication(context, 'UNIT', context.unitId);

    const resolved = await recipients.recipientsFor({
      type: NotificationType.CommunicationPublished,
      resourceId: communicationId,
      condominiumId: context.condominiumId,
    });

    expect(resolved).toEqual({ tenantId: context.tenantId, userIds: [context.residentId] });
  });

  it('comunicado por bloco e para o condomínio inteiro', async () => {
    const context = await seed();
    const byBlock = await communication(context, 'BLOCK', context.blockId);
    const everyone = await communication(context, 'CONDOMINIUM', null);

    const block = await recipients.recipientsFor({
      type: NotificationType.CommunicationPublished,
      resourceId: byBlock,
      condominiumId: context.condominiumId,
    });
    const all = await recipients.recipientsFor({
      type: NotificationType.CommunicationPublished,
      resourceId: everyone,
      condominiumId: context.condominiumId,
    });

    expect(block?.userIds).toEqual([context.residentId]);
    expect([...(all?.userIds ?? [])].sort()).toEqual(
      [context.neighborId, context.residentId].sort(),
    );
  });

  it('reserva pendente avisa só quem tem permissão de aprovar', async () => {
    const context = await seed();

    const resolved = await recipients.recipientsFor({
      type: NotificationType.ReservationPending,
      resourceId: 'qualquer',
      condominiumId: context.condominiumId,
    });

    expect(resolved?.userIds).toEqual([context.approverId]);
  });

  it('distribuir duas vezes o mesmo evento grava uma notificação só por usuário', async () => {
    const context = await seed();
    const communicationId = await communication(context, 'CONDOMINIUM', null);
    const source = {
      type: NotificationType.CommunicationPublished,
      resourceId: communicationId,
      condominiumId: context.condominiumId,
    };

    expect(await fanOut.execute(source)).toBe(2);
    expect(await fanOut.execute(source)).toBe(0);
    expect(await prisma.notification.count()).toBe(2);

    const page = await repository.findPageForUser(
      context.residentId,
      { unreadOnly: true },
      { page: 1, limit: 20 },
    );
    expect(page.data[0].payload).toEqual({
      resourceId: communicationId,
      condominiumId: context.condominiumId,
    });
    expect(await repository.markAllRead(context.residentId, new Date())).toBe(1);
    const unread = await repository.findPageForUser(
      context.residentId,
      { unreadOnly: true },
      { page: 1, limit: 20 },
    );
    expect(unread.meta.total).toBe(0);
  });

  it('abrir o comunicado lê a notificação dele, sem tocar nas outras nem nas de outro usuário', async () => {
    const context = await seed();
    const opened = await communication(context, 'CONDOMINIUM', null);
    const other = await communication(context, 'CONDOMINIUM', null);
    for (const resourceId of [opened, other]) {
      await fanOut.execute({
        type: NotificationType.CommunicationPublished,
        resourceId,
        condominiumId: context.condominiumId,
      });
    }
    const markResource = new MarkResourceNotificationsReadUseCase(
      repository,
      new FixedClock(new Date('2026-09-29T13:00:00Z')),
    );

    expect(await markResource.execute(context.residentId, opened)).toBe(1);
    expect(await markResource.execute(context.residentId, opened)).toBe(0);
    const unread = await prisma.notification.findMany({
      where: { readAt: null },
      select: { userId: true, sourceKey: true },
    });
    expect(unread).toHaveLength(3);
    expect(unread).not.toContainEqual({
      userId: context.residentId,
      sourceKey: `communication.published:${opened}`,
    });
  });

  it('não encontra destinatário de recurso de outro condomínio', async () => {
    const context = await seed();

    const resolved = await recipients.recipientsFor({
      type: NotificationType.ReservationApproved,
      resourceId: '00000000-0000-4000-8000-000000000009',
      condominiumId: context.condominiumId,
    });

    expect(resolved?.userIds).toEqual([]);
  });
});
