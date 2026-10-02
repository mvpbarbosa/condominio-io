import { PrismaPg } from '@prisma/adapter-pg';
import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client';
import {
  ALL_PERMISSION_KEYS,
  PLATFORM_ADMIN_ROLE,
} from '../src/modules/identity/domain/permissions';
import { PLATFORM_TENANT_ID, PLATFORM_TENANT_NAME } from './platform';

async function seedPermissions(prisma: PrismaClient): Promise<void> {
  for (const key of ALL_PERMISSION_KEYS) {
    await prisma.permission.upsert({ where: { key }, create: { key }, update: {} });
  }
}

async function seedPlatformTenant(prisma: PrismaClient): Promise<void> {
  await prisma.tenant.upsert({
    where: { id: PLATFORM_TENANT_ID },
    create: { id: PLATFORM_TENANT_ID, name: PLATFORM_TENANT_NAME },
    update: { name: PLATFORM_TENANT_NAME },
  });
}

async function seedPlatformAdminRole(prisma: PrismaClient): Promise<void> {
  // Role global tem condominiumId nulo, o que o upsert por chave composta não alcança.
  const existing = await prisma.role.findFirst({
    where: { condominiumId: null, name: PLATFORM_ADMIN_ROLE.name },
  });
  const role =
    existing ??
    (await prisma.role.create({
      data: { name: PLATFORM_ADMIN_ROLE.name, isSystemDefault: true },
    }));

  const permissions = await prisma.permission.findMany({
    where: { key: { in: [...PLATFORM_ADMIN_ROLE.permissions] } },
  });
  await prisma.rolePermission.createMany({
    data: permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id })),
    skipDuplicates: true,
  });
}

export async function seed(prisma: PrismaClient): Promise<void> {
  await seedPermissions(prisma);
  await seedPlatformTenant(prisma);
  await seedPlatformAdminRole(prisma);
}

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required to run the seed');
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    await seed(prisma);
    console.log(`seed aplicado: ${ALL_PERMISSION_KEYS.length} permissões e role de plataforma`);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
