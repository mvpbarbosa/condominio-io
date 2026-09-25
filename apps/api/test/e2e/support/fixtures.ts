import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../src/generated/prisma/client';
import { Argon2PasswordHasher } from '../../../src/modules/identity/infrastructure/crypto/argon2-password-hasher';

export const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://condominio:condominio@localhost:5432/condominio';

// Nomes fixos para o seed ser idempotente: cada execução remove o que a anterior deixou.
export const E2E_TENANT_NAME = 'Tenant E2E';
export const E2E_EMAIL = 'morador-e2e@condominio.io';
export const E2E_PASSWORD = 'senha-do-e2e-123';
export const E2E_PERSON_NAME = 'Morador E2E';
export const E2E_CPF_LAST4 = '4725';

export interface AuthFixtures {
  tenantId: string;
  condominiumId: string;
  personId: string;
  userId: string;
  roleId: string;
}

export function createPrisma(): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: DATABASE_URL }) });
}

async function removePreviousRun(prisma: PrismaClient): Promise<void> {
  const tenant = await prisma.tenant.findFirst({ where: { name: E2E_TENANT_NAME } });
  if (!tenant) return;

  const tenantId = tenant.id;
  await prisma.refreshToken.deleteMany({ where: { user: { tenantId } } });
  await prisma.membershipRole.deleteMany({ where: { membership: { user: { tenantId } } } });
  await prisma.condominiumMembership.deleteMany({ where: { user: { tenantId } } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.role.deleteMany({ where: { condominium: { tenantId } } });
  await prisma.condominium.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
}

export async function seedAuthFixtures(prisma: PrismaClient): Promise<AuthFixtures> {
  await removePreviousRun(prisma);

  const tenant = await prisma.tenant.create({ data: { name: E2E_TENANT_NAME } });
  const condominium = await prisma.condominium.create({
    data: {
      tenantId: tenant.id,
      name: 'Residencial E2E',
      legalName: 'Residencial E2E LTDA',
      document: 'doc-e2e',
      address: {},
    },
  });
  const person = await prisma.person.create({
    data: { tenantId: tenant.id, fullName: E2E_PERSON_NAME, cpfLast4: E2E_CPF_LAST4 },
  });
  const user = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      personId: person.id,
      email: E2E_EMAIL,
      status: 'ACTIVE',
      passwordHash: await new Argon2PasswordHasher().hash(E2E_PASSWORD),
    },
  });
  const role = await prisma.role.create({
    data: { condominiumId: condominium.id, name: 'morador' },
  });
  const membership = await prisma.condominiumMembership.create({
    data: { userId: user.id, condominiumId: condominium.id, status: 'ACTIVE' },
  });
  await prisma.membershipRole.create({
    data: { membershipId: membership.id, roleId: role.id },
  });

  return {
    tenantId: tenant.id,
    condominiumId: condominium.id,
    personId: person.id,
    userId: user.id,
    roleId: role.id,
  };
}
