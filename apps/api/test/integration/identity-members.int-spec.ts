import type { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../src/core/config/env.validation';
import { PrismaService } from '../../src/core/database/prisma.service';
import { PrismaTransactionRunner } from '../../src/core/database/prisma-transaction-runner';
import { EventEmitterDomainEventPublisher } from '../../src/core/events/event-emitter-domain-event-publisher';
import { FixedClock } from '../../src/modules/identity/application/use-cases/identity.fixtures';
import { ReplaceMemberRolesUseCase } from '../../src/modules/identity/application/use-cases/manage-members.use-cases';
import { MembershipStatus } from '../../src/modules/identity/domain/entities/condominium-membership';
import {
  Invitation,
  InvitationChannel,
} from '../../src/modules/identity/domain/entities/invitation';
import { Role } from '../../src/modules/identity/domain/entities/role';
import { AdministrativeCapacityError } from '../../src/modules/identity/domain/errors';
import {
  ALL_PERMISSION_KEYS,
  PERMISSIONS,
  type PermissionKey,
} from '../../src/modules/identity/domain/permissions';
import { PrismaInvitationRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-invitation.repository';
import { PrismaMemberDirectory } from '../../src/modules/identity/infrastructure/prisma/prisma-member.directory';
import {
  administrationLockKey,
  PrismaMembershipRepository,
} from '../../src/modules/identity/infrastructure/prisma/prisma-membership.repository';
import { PrismaRoleRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-role.repository';
import { TEST_DATABASE_URL, truncateAllTables } from './support/database';

const config = {
  get: () => TEST_DATABASE_URL,
} as unknown as ConfigService<EnvironmentVariables, true>;

const prisma = new PrismaService(config);
const memberships = new PrismaMembershipRepository(prisma);
const roles = new PrismaRoleRepository(prisma);
const directory = new PrismaMemberDirectory(prisma);
const invitations = new PrismaInvitationRepository(prisma);
const FIRST_PAGE = { page: 1, limit: 20 };

// Faz as duas transações contarem antes de qualquer uma gravar, que é a janela da corrida. Sem
// esperar para sempre: com a trava, a segunda só chega aqui depois do commit da primeira.
class RendezvousMembershipRepository extends PrismaMembershipRepository {
  private arrivals = 0;
  private open: () => void = () => undefined;
  private readonly gate = new Promise<void>((resolve) => {
    this.open = resolve;
  });

  override async countActiveWithPermission(
    ...args: Parameters<PrismaMembershipRepository['countActiveWithPermission']>
  ): Promise<number> {
    const count = await super.countActiveWithPermission(...args);
    this.arrivals += 1;
    if (this.arrivals >= 2) this.open();
    await Promise.race([this.gate, new Promise((resolve) => setTimeout(resolve, 500))]);
    return count;
  }
}

function replaceRolesWith(repository: PrismaMembershipRepository): ReplaceMemberRolesUseCase {
  return new ReplaceMemberRolesUseCase(
    repository,
    roles,
    directory,
    new PrismaTransactionRunner(prisma),
    new EventEmitterDomainEventPublisher(new EventEmitter2()),
    new FixedClock(new Date('2026-09-30T12:00:00Z')),
  );
}

interface Context {
  tenantId: string;
  condominiumId: string;
  otherCondominiumId: string;
  sindicoRoleId: string;
  moradorRoleId: string;
}

async function condominium(tenantId: string, label: string): Promise<string> {
  const created = await prisma.condominium.create({
    data: {
      tenantId,
      name: `Residencial ${label}`,
      legalName: `Residencial ${label} LTDA`,
      document: `doc-${label}`,
      address: {},
    },
  });
  return created.id;
}

async function role(condominiumId: string, name: string, keys: PermissionKey[]): Promise<string> {
  const created = Role.create({ condominiumId, name, permissionKeys: keys });
  await roles.save(created);
  return created.id;
}

async function member(
  context: Context,
  fullName: string,
  roleIds: string[],
  options: {
    status?: 'ACTIVE' | 'SUSPENDED';
    userStatus?: 'ACTIVE' | 'BLOCKED';
    condominiumId?: string;
  } = {},
): Promise<string> {
  const person = await prisma.person.create({ data: { tenantId: context.tenantId, fullName } });
  const user = await prisma.user.create({
    data: {
      tenantId: context.tenantId,
      personId: person.id,
      email: `${fullName.toLowerCase().replace(/\s+/g, '.')}@condominio.io`,
      status: options.userStatus ?? 'ACTIVE',
    },
  });
  const membership = await prisma.condominiumMembership.create({
    data: {
      userId: user.id,
      condominiumId: options.condominiumId ?? context.condominiumId,
      status: options.status ?? 'ACTIVE',
    },
  });
  if (roleIds.length > 0) {
    await prisma.membershipRole.createMany({
      data: roleIds.map((roleId) => ({ membershipId: membership.id, roleId })),
    });
  }
  return membership.id;
}

async function seed(): Promise<Context> {
  await prisma.permission.createMany({
    data: ALL_PERMISSION_KEYS.map((key) => ({ key })),
    skipDuplicates: true,
  });
  const tenant = await prisma.tenant.create({ data: { name: 'Tenant membros' } });
  const condominiumId = await condominium(tenant.id, 'membros');
  return {
    tenantId: tenant.id,
    condominiumId,
    otherCondominiumId: await condominium(tenant.id, 'vizinho'),
    sindicoRoleId: await role(condominiumId, 'sindico', [
      PERMISSIONS.roleManage,
      PERMISSIONS.reservationApprove,
    ]),
    moradorRoleId: await role(condominiumId, 'morador', [PERMISSIONS.reservationCreate]),
  };
}

describe('membros no Postgres', () => {
  let context: Context;

  beforeEach(async () => {
    await truncateAllTables(prisma);
    context = await seed();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('conta só membro ativo, de usuário ativo, que administra papéis', async () => {
    const ana = await member(context, 'Ana Síndica', [context.sindicoRoleId]);
    await member(context, 'Bruno Suspenso', [context.sindicoRoleId], { status: 'SUSPENDED' });
    await member(context, 'Carla Bloqueada', [context.sindicoRoleId], { userStatus: 'BLOCKED' });
    await member(context, 'Davi Morador', [context.moradorRoleId]);
    const count = (excluding = {}) =>
      memberships.countActiveWithPermission(
        context.condominiumId,
        PERMISSIONS.roleManage,
        excluding,
      );

    expect(await count()).toBe(1);
    expect(await count({ membershipId: ana })).toBe(0);
    expect(await count({ roleId: context.sindicoRoleId })).toBe(0);
  });

  it('lista os membros por nome com os papéis e filtra por situação e papel', async () => {
    await member(context, 'Zeca Morador', [context.moradorRoleId]);
    const ana = await member(context, 'Ana Síndica', [
      context.sindicoRoleId,
      context.moradorRoleId,
    ]);
    await member(context, 'Bia Suspensa', [context.moradorRoleId], { status: 'SUSPENDED' });
    await member(context, 'Fora Daqui', [], { condominiumId: context.otherCondominiumId });

    const all = await directory.findPage({ condominiumId: context.condominiumId }, FIRST_PAGE);
    const suspended = await directory.findPage(
      { condominiumId: context.condominiumId, status: MembershipStatus.Suspended },
      FIRST_PAGE,
    );
    const managers = await directory.findPage(
      { condominiumId: context.condominiumId, roleId: context.sindicoRoleId },
      FIRST_PAGE,
    );

    expect(all.data.map((view) => view.fullName)).toEqual([
      'Ana Síndica',
      'Bia Suspensa',
      'Zeca Morador',
    ]);
    expect(all.meta.total).toBe(3);
    expect(all.data[0]).toMatchObject({
      membershipId: ana,
      email: 'ana.síndica@condominio.io',
      userStatus: 'ACTIVE',
      status: 'ACTIVE',
      roles: [
        { id: context.moradorRoleId, name: 'morador' },
        { id: context.sindicoRoleId, name: 'sindico' },
      ],
    });
    const anaUser = await prisma.user.findFirstOrThrow({
      where: { email: 'ana.síndica@condominio.io' },
    });
    expect(all.data[0]?.personId).toBe(anaUser.personId);
    expect(suspended.data.map((view) => view.fullName)).toEqual(['Bia Suspensa']);
    expect(managers.data.map((view) => view.fullName)).toEqual(['Ana Síndica']);
    expect(await directory.findOne(ana, context.otherCondominiumId)).toBeNull();
  });

  it('a trava de administração espera a transação que a segura', async () => {
    let release!: () => void;
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    let taken!: () => void;
    const locked = new Promise<void>((resolve) => {
      taken = resolve;
    });
    const holder = prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${administrationLockKey(context.condominiumId)}, 0))`;
        taken();
        await released;
      },
      { timeout: 15_000 },
    );
    await locked;

    let done = false;
    const waiting = prisma
      .runInTransaction(() => memberships.lockAdministration(context.condominiumId))
      .then(() => {
        done = true;
      });
    await expect
      .poll(async () => {
        const [row] = await prisma.$queryRaw<{ waiting: number }[]>`
          SELECT count(*)::int AS waiting FROM pg_locks
          WHERE locktype = 'advisory' AND NOT granted
            AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`;
        return row?.waiting;
      })
      .toBe(1);
    expect(done).toBe(false);

    release();
    await holder;
    await waiting;
    expect(done).toBe(true);
  });

  // Sem a trava, cada rebaixamento veria o outro síndico como capacidade que sobra e os dois
  // passariam, deixando o condomínio sem ninguém que administre papéis.
  it('dois síndicos rebaixando um ao outro ao mesmo tempo: só um passa (RN-065)', async () => {
    const ana = await member(context, 'Ana Síndica', [context.sindicoRoleId]);
    const beto = await member(context, 'Beto Síndico', [context.sindicoRoleId]);
    const replaceRoles = replaceRolesWith(new RendezvousMembershipRepository(prisma));
    const demote = (membershipId: string) =>
      replaceRoles.execute({
        condominiumId: context.condominiumId,
        membershipId,
        roleIds: [context.moradorRoleId],
      });

    const results = await Promise.allSettled([demote(ana), demote(beto)]);

    const rejected = results.filter((result) => result.status === 'rejected');
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.reason).toBeInstanceOf(AdministrativeCapacityError);
    expect(
      await memberships.countActiveWithPermission(context.condominiumId, PERMISSIONS.roleManage),
    ).toBe(1);
  });

  it('convite guarda o papel que o aceite vai conceder', async () => {
    const person = await prisma.person.create({
      data: { tenantId: context.tenantId, fullName: 'Gestora Convidada' },
    });
    const invitation = Invitation.issue({
      tenantId: context.tenantId,
      condominiumId: context.condominiumId,
      personId: person.id,
      channel: InvitationChannel.Email,
      destination: 'gestora@condominio.io',
      tokenHash: 'hash-do-convite-com-papel',
      context: 'onboarding',
      roleId: context.sindicoRoleId,
      expiresAt: new Date(Date.now() + 3_600_000),
    });

    await invitations.save(invitation);

    const found = await invitations.findByTokenHash('hash-do-convite-com-papel');
    expect(found?.roleId).toBe(context.sindicoRoleId);
  });
});
