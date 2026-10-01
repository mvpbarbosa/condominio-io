import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { bootstrapPlatformAdmin } from '../../prisma/platform-admin';
import { PLATFORM_TENANT_ID } from '../../prisma/platform';
import { PLATFORM_ADMIN_ROLE } from '../../src/modules/identity/domain/permissions';
import { Argon2PasswordHasher } from '../../src/modules/identity/infrastructure/crypto/argon2-password-hasher';
import { InvalidValueError } from '../../src/shared/domain/domain-error';
import { createTestPrisma, truncateAllTables } from './support/database';

const prisma = createTestPrisma();
const hasher = new Argon2PasswordHasher();
const ADMIN = {
  email: 'Admin@Condominio.io',
  fullName: '  Ana   Plataforma ',
  password: 'senha-do-admin-123',
};

// O que o seed deixa pronto: tenant reservado e papel global (ADR-0009).
async function seedPlatform(): Promise<string> {
  await prisma.tenant.create({ data: { id: PLATFORM_TENANT_ID, name: 'Plataforma' } });
  const role = await prisma.role.create({
    data: { name: PLATFORM_ADMIN_ROLE.name, isSystemDefault: true },
  });
  return role.id;
}

describe('primeiro admin da plataforma', () => {
  beforeEach(async () => {
    await truncateAllTables(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('cria pessoa e conta ativa no tenant da plataforma, com a senha em hash e o papel global', async () => {
    const roleId = await seedPlatform();

    expect(await bootstrapPlatformAdmin(prisma, hasher, ADMIN)).toBe('created');

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@condominio.io' },
      include: { person: true, globalRoles: true },
    });
    expect(user).toMatchObject({ tenantId: PLATFORM_TENANT_ID, status: 'ACTIVE' });
    expect(user.person.fullName).toBe('Ana Plataforma');
    expect(user.globalRoles.map((link) => link.roleId)).toEqual([roleId]);
    expect(user.passwordHash).not.toContain(ADMIN.password);
    expect(await hasher.verify(user.passwordHash ?? '', ADMIN.password)).toBe(true);
  });

  it('rodar de novo não duplica nada nem troca a senha', async () => {
    await seedPlatform();
    await bootstrapPlatformAdmin(prisma, hasher, ADMIN);
    const before = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@condominio.io' } });

    const outcome = await bootstrapPlatformAdmin(prisma, hasher, {
      ...ADMIN,
      password: 'outra-senha-qualquer-1',
    });

    const after = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@condominio.io' } });
    expect(outcome).toBe('unchanged');
    expect(after.passwordHash).toBe(before.passwordHash);
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.userRole.count()).toBe(1);
  });

  it('conta da plataforma sem o papel recebe o papel', async () => {
    await seedPlatform();
    const person = await prisma.person.create({
      data: { tenantId: PLATFORM_TENANT_ID, fullName: 'Ana Plataforma' },
    });
    await prisma.user.create({
      data: {
        tenantId: PLATFORM_TENANT_ID,
        personId: person.id,
        email: 'admin@condominio.io',
        status: 'ACTIVE',
      },
    });

    expect(await bootstrapPlatformAdmin(prisma, hasher, ADMIN)).toBe('role-granted');
    expect(await prisma.userRole.count()).toBe(1);
  });

  it('não transforma conta de cliente em admin da plataforma', async () => {
    await seedPlatform();
    const client = await prisma.tenant.create({ data: { name: 'Cliente' } });
    const person = await prisma.person.create({
      data: { tenantId: client.id, fullName: 'Pessoa do Cliente' },
    });
    await prisma.user.create({
      data: {
        tenantId: client.id,
        personId: person.id,
        email: 'admin@condominio.io',
        status: 'ACTIVE',
      },
    });

    await expect(bootstrapPlatformAdmin(prisma, hasher, ADMIN)).rejects.toThrow(
      /já é de um cliente/,
    );
    expect(await prisma.userRole.count()).toBe(0);
  });

  it('pede o seed antes e recusa senha curta sem gravar nada', async () => {
    await expect(bootstrapPlatformAdmin(prisma, hasher, ADMIN)).rejects.toThrow(/seed/);

    await seedPlatform();
    await expect(
      bootstrapPlatformAdmin(prisma, hasher, { ...ADMIN, password: 'curta' }),
    ).rejects.toBeInstanceOf(InvalidValueError);
    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.person.count()).toBe(0);
  });
});
