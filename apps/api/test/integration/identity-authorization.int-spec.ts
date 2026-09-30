import type { ConfigService } from '@nestjs/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../src/core/config/env.validation';
import { PrismaService } from '../../src/core/database/prisma.service';
import { Role } from '../../src/modules/identity/domain/entities/role';
import {
  ALL_PERMISSION_KEYS,
  PERMISSIONS,
  PLATFORM_ADMIN_ROLE,
  SYSTEM_ROLES,
} from '../../src/modules/identity/domain/permissions';
import { PrismaAuthorizationRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-authorization.repository';
import { PrismaRoleRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-role.repository';
import { TEST_DATABASE_URL, truncateAllTables } from './support/database';

const config = {
  get: () => TEST_DATABASE_URL,
} as unknown as ConfigService<EnvironmentVariables, true>;

const prisma = new PrismaService(config);
const roles = new PrismaRoleRepository(prisma);
const authorization = new PrismaAuthorizationRepository(prisma);

interface Context {
  tenantId: string;
  condominiumId: string;
  userId: string;
  membershipId: string;
}

async function seedPermissionCatalog(): Promise<void> {
  await prisma.permission.createMany({
    data: ALL_PERMISSION_KEYS.map((key) => ({ key })),
    skipDuplicates: true,
  });
}

async function seedContext(label: string): Promise<Context> {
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
  const person = await prisma.person.create({
    data: { tenantId: tenant.id, fullName: `Pessoa ${label}` },
  });
  const user = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      personId: person.id,
      email: `user-${label}@condominio.io`,
      status: 'ACTIVE',
      passwordHash: 'hash',
    },
  });
  const membership = await prisma.condominiumMembership.create({
    data: { userId: user.id, condominiumId: condominium.id, status: 'ACTIVE' },
  });

  return {
    tenantId: tenant.id,
    condominiumId: condominium.id,
    userId: user.id,
    membershipId: membership.id,
  };
}

async function grantRole(context: Context, name: string, keys: string[]): Promise<string> {
  const role = Role.create({
    condominiumId: context.condominiumId,
    name,
    permissionKeys: keys as never,
  });
  await roles.save(role);
  await prisma.membershipRole.create({
    data: { membershipId: context.membershipId, roleId: role.id },
  });
  return role.id;
}

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await truncateAllTables(prisma);
  await seedPermissionCatalog();
});

describe('PrismaRoleRepository', () => {
  it('salva papel com permissões e recarrega as chaves', async () => {
    const context = await seedContext('a');
    const role = Role.create({
      condominiumId: context.condominiumId,
      name: 'zelador',
      permissionKeys: [PERMISSIONS.spaceRead, PERMISSIONS.reservationRead],
    });

    await roles.save(role);

    const reloaded = await roles.findByIdForCondominium(role.id, context.condominiumId);
    expect(reloaded?.permissionKeys).toEqual(
      expect.arrayContaining([PERMISSIONS.spaceRead, PERMISSIONS.reservationRead]),
    );
  });

  it('substitui as permissões ao salvar de novo', async () => {
    const context = await seedContext('a');
    const role = Role.create({
      condominiumId: context.condominiumId,
      name: 'zelador',
      permissionKeys: [PERMISSIONS.spaceRead],
    });
    await roles.save(role);

    role.replacePermissions([PERMISSIONS.reservationApprove]);
    await roles.save(role);

    const reloaded = await roles.findByIdForCondominium(role.id, context.condominiumId);
    expect(reloaded?.permissionKeys).toEqual([PERMISSIONS.reservationApprove]);
  });

  it('não encontra papel de outro condomínio', async () => {
    const context = await seedContext('a');
    const other = await seedContext('b');
    const role = Role.create({
      condominiumId: context.condominiumId,
      name: 'zelador',
      permissionKeys: [PERMISSIONS.spaceRead],
    });
    await roles.save(role);

    await expect(roles.findByIdForCondominium(role.id, other.condominiumId)).resolves.toBeNull();
    await expect(roles.findByCondominium(other.condominiumId)).resolves.toEqual([]);
  });

  it('detecta nome já usado no condomínio', async () => {
    const context = await seedContext('a');
    await grantRole(context, 'zelador', [PERMISSIONS.spaceRead]);

    await expect(roles.existsWithName(context.condominiumId, 'zelador')).resolves.toBe(true);
    await expect(roles.existsWithName(context.condominiumId, 'outro')).resolves.toBe(false);
  });
});

describe('PrismaAuthorizationRepository', () => {
  it('junta as permissões de todos os papéis da membership', async () => {
    const context = await seedContext('a');
    await grantRole(context, SYSTEM_ROLES.morador, [PERMISSIONS.spaceRead]);
    await grantRole(context, 'aprovador', [PERMISSIONS.reservationApprove]);

    const access = await authorization.findCondominiumAccess(context.userId, context.condominiumId);

    expect(access?.tenantId).toBe(context.tenantId);
    expect(access?.membershipId).toBe(context.membershipId);
    expect(access?.permissions).toEqual(
      expect.arrayContaining([PERMISSIONS.spaceRead, PERMISSIONS.reservationApprove]),
    );
  });

  it('não repete permissão presente em dois papéis', async () => {
    const context = await seedContext('a');
    await grantRole(context, 'um', [PERMISSIONS.spaceRead]);
    await grantRole(context, 'dois', [PERMISSIONS.spaceRead]);

    const access = await authorization.findCondominiumAccess(context.userId, context.condominiumId);

    expect(access?.permissions).toEqual([PERMISSIONS.spaceRead]);
  });

  it('não dá acesso com membership suspensa', async () => {
    const context = await seedContext('a');
    await grantRole(context, SYSTEM_ROLES.morador, [PERMISSIONS.spaceRead]);
    await prisma.condominiumMembership.update({
      where: { id: context.membershipId },
      data: { status: 'SUSPENDED' },
    });

    await expect(
      authorization.findCondominiumAccess(context.userId, context.condominiumId),
    ).resolves.toBeNull();
  });

  it('não dá acesso a condomínio de outro usuário ou tenant', async () => {
    const context = await seedContext('a');
    const other = await seedContext('b');
    await grantRole(context, SYSTEM_ROLES.morador, [PERMISSIONS.spaceRead]);

    await expect(
      authorization.findCondominiumAccess(context.userId, other.condominiumId),
    ).resolves.toBeNull();
    await expect(
      authorization.findCondominiumAccess(other.userId, context.condominiumId),
    ).resolves.toBeNull();
  });

  it('devolve permissões de plataforma apenas para papel global atribuído', async () => {
    const context = await seedContext('a');
    const platformRole = Role.create({
      name: PLATFORM_ADMIN_ROLE.name,
      permissionKeys: [...PLATFORM_ADMIN_ROLE.permissions],
      isSystemDefault: true,
    });
    await roles.save(platformRole);

    await expect(authorization.findPlatformPermissions(context.userId)).resolves.toEqual([]);

    await prisma.userRole.create({ data: { userId: context.userId, roleId: platformRole.id } });

    await expect(authorization.findPlatformPermissions(context.userId)).resolves.toEqual(
      expect.arrayContaining([PERMISSIONS.platformTenantManage, PERMISSIONS.platformPlanManage]),
    );
  });

  it('monta o contexto de cada condomínio ativo com nome, papéis e permissões', async () => {
    const context = await seedContext('a');
    await grantRole(context, 'portaria', [PERMISSIONS.spaceRead]);
    await grantRole(context, 'gestao', [PERMISSIONS.spaceRead, PERMISSIONS.roleManage]);

    const contexts = await authorization.findMembershipContexts(context.userId);

    expect(contexts).toEqual([
      {
        membershipId: context.membershipId,
        condominiumId: context.condominiumId,
        condominiumName: 'Residencial a',
        timezone: 'America/Sao_Paulo',
        roles: [
          { id: expect.any(String) as unknown, name: 'gestao' },
          { id: expect.any(String) as unknown, name: 'portaria' },
        ],
        permissions: [PERMISSIONS.roleManage, PERMISSIONS.spaceRead],
      },
    ]);

    await prisma.tenant.update({ where: { id: context.tenantId }, data: { status: 'SUSPENDED' } });
    await expect(authorization.findMembershipContexts(context.userId)).resolves.toEqual([]);
  });
});
