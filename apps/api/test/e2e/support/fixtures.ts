import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../src/generated/prisma/client';
import { Argon2PasswordHasher } from '../../../src/modules/identity/infrastructure/crypto/argon2-password-hasher';
import {
  ALL_PERMISSION_KEYS,
  DEFAULT_CONDOMINIUM_ROLES,
  PERMISSIONS,
  PLATFORM_ADMIN_ROLE,
  SYSTEM_ROLES,
} from '../../../src/modules/identity/domain/permissions';
import { E2E_DATABASE_URL } from './environment';

export const DATABASE_URL = E2E_DATABASE_URL;

// Nomes fixos para o seed ser idempotente: cada execução remove o que a anterior deixou.
export const E2E_TENANT_NAME = 'Tenant E2E';
export const E2E_OTHER_TENANT_NAME = 'Tenant E2E Outro';
export const E2E_EMAIL = 'morador-e2e@condominio.io';
export const E2E_SINDICO_EMAIL = 'sindico-e2e@condominio.io';
// Conta própria para o fluxo de pedidos: aprovar altera a pessoa, e o morador principal é
// conferido por outros arquivos que rodam em paralelo.
export const E2E_REQUESTER_EMAIL = 'solicitante-e2e@condominio.io';
export const E2E_OTHER_TENANT_EMAIL = 'morador-outro-e2e@condominio.io';
export const E2E_PASSWORD = 'senha-do-e2e-123';
export const E2E_PERSON_NAME = 'Morador E2E';
export const E2E_CPF_LAST4 = '4725';
export const E2E_SYSTEM_ROLE_NAME = 'papel-do-sistema';
export const E2E_PLATFORM_TENANT_NAME = 'Tenant E2E Plataforma';
export const E2E_PLATFORM_EMAIL = 'plataforma-e2e@condominio.io';
export const E2E_CONDOMINIUM_NAME = 'Residencial E2E';
// Condomínio com bloco não aceita unidade sem bloco (ADR-0029): toda unidade de teste fica neste.
export const E2E_BLOCK_NAME = 'Bloco E2E';
export const E2E_ONBOARDING_PREFIX = 'E2E Onboarding';
export const E2E_PLAN_PREFIX = 'Plano E2E';
export const E2E_ADDRESS = {
  street: 'Rua das Palmeiras',
  number: '1000',
  district: 'Centro',
  city: 'São Paulo',
  state: 'SP',
  zipCode: '01311000',
};

export interface AuthFixtures {
  tenantId: string;
  platformUserId: string;
  condominiumId: string;
  blockId: string;
  personId: string;
  userId: string;
  moradorRoleId: string;
  sindicoRoleId: string;
  administradorRoleId: string;
  systemRoleId: string;
  otherCondominiumId: string;
}

export function createPrisma(): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: DATABASE_URL }) });
}

async function removeTenant(prisma: PrismaClient, name: string): Promise<void> {
  const tenant = await prisma.tenant.findFirst({ where: { name } });
  if (tenant) await removeTenantById(prisma, tenant.id);
}

// Tenants e planos do fluxo de plataforma levam nome único por execução; o seed apaga os de
// execuções anteriores pelo prefixo.
async function removeOnboardingData(prisma: PrismaClient): Promise<void> {
  const leftovers = await prisma.tenant.findMany({
    where: { name: { startsWith: E2E_ONBOARDING_PREFIX } },
    select: { id: true },
  });
  for (const { id } of leftovers) {
    await removeTenantById(prisma, id);
  }
  await prisma.plan.deleteMany({ where: { name: { startsWith: E2E_PLAN_PREFIX } } });
}

export async function removeTenantById(prisma: PrismaClient, tenantId: string): Promise<void> {
  await prisma.subscription.deleteMany({ where: { tenantId } });
  await prisma.refreshToken.deleteMany({ where: { user: { tenantId } } });
  await prisma.passwordResetToken.deleteMany({ where: { user: { tenantId } } });
  await prisma.notification.deleteMany({ where: { tenantId } });
  // Ator de outro tenant (usuário de plataforma) também prende a linha pela chave estrangeira.
  await prisma.auditLog.deleteMany({ where: { OR: [{ tenantId }, { actor: { tenantId } }] } });
  await prisma.request.deleteMany({ where: { condominium: { tenantId } } });
  const inTenant = { condominium: { tenantId } };
  await prisma.reservationGuest.deleteMany({ where: { reservation: inTenant } });
  await prisma.reservationVisitorVehicle.deleteMany({ where: { reservation: inTenant } });
  await prisma.reservation.deleteMany({ where: inTenant });
  await prisma.spaceBlock.deleteMany({ where: { space: inTenant } });
  await prisma.spaceScheduleException.deleteMany({ where: { space: inTenant } });
  await prisma.spaceSchedule.deleteMany({ where: { space: inTenant } });
  await prisma.space.deleteMany({ where: inTenant });
  await prisma.communicationImage.deleteMany({ where: { communication: inTenant } });
  await prisma.communicationAudience.deleteMany({ where: { communication: inTenant } });
  await prisma.communication.deleteMany({ where: inTenant });
  await prisma.personUnit.deleteMany({ where: { person: { tenantId } } });
  await prisma.invitation.deleteMany({ where: { tenantId } });
  await prisma.userRole.deleteMany({ where: { user: { tenantId } } });
  await prisma.membershipRole.deleteMany({ where: { membership: { user: { tenantId } } } });
  await prisma.condominiumMembership.deleteMany({ where: { user: { tenantId } } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.rolePermission.deleteMany({ where: { role: { condominium: { tenantId } } } });
  await prisma.role.deleteMany({ where: { condominium: { tenantId } } });
  await prisma.vehicle.deleteMany({ where: { unit: { condominium: { tenantId } } } });
  await prisma.parkingSpace.deleteMany({ where: { condominium: { tenantId } } });
  await prisma.unit.deleteMany({ where: { condominium: { tenantId } } });
  await prisma.block.deleteMany({ where: { condominium: { tenantId } } });
  await prisma.condominium.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
}

async function createRole(
  prisma: PrismaClient,
  condominiumId: string,
  name: string,
  keys: readonly string[],
  isSystemDefault = false,
): Promise<string> {
  const role = await prisma.role.create({ data: { condominiumId, name, isSystemDefault } });
  const permissions = await prisma.permission.findMany({ where: { key: { in: [...keys] } } });
  await prisma.rolePermission.createMany({
    data: permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id })),
    skipDuplicates: true,
  });
  return role.id;
}

async function createAccount(
  prisma: PrismaClient,
  input: {
    tenantId: string;
    condominiumId: string;
    email: string;
    fullName: string;
    roleId?: string;
  },
): Promise<{ userId: string; personId: string; membershipId: string }> {
  const person = await prisma.person.create({
    data: { tenantId: input.tenantId, fullName: input.fullName, cpfLast4: E2E_CPF_LAST4 },
  });
  const user = await prisma.user.create({
    data: {
      tenantId: input.tenantId,
      personId: person.id,
      email: input.email,
      status: 'ACTIVE',
      passwordHash: await new Argon2PasswordHasher().hash(E2E_PASSWORD),
    },
  });
  const membership = await prisma.condominiumMembership.create({
    data: { userId: user.id, condominiumId: input.condominiumId, status: 'ACTIVE' },
  });
  if (input.roleId) {
    await prisma.membershipRole.create({
      data: { membershipId: membership.id, roleId: input.roleId },
    });
  }
  return { userId: user.id, personId: person.id, membershipId: membership.id };
}

export async function seedAuthFixtures(prisma: PrismaClient): Promise<AuthFixtures> {
  await removeOnboardingData(prisma);
  await removeTenant(prisma, E2E_TENANT_NAME);
  await removeTenant(prisma, E2E_OTHER_TENANT_NAME);
  await removeTenant(prisma, E2E_PLATFORM_TENANT_NAME);

  await prisma.permission.createMany({
    data: ALL_PERMISSION_KEYS.map((key) => ({ key })),
    skipDuplicates: true,
  });

  const tenant = await prisma.tenant.create({ data: { name: E2E_TENANT_NAME } });
  const condominium = await prisma.condominium.create({
    data: {
      tenantId: tenant.id,
      name: E2E_CONDOMINIUM_NAME,
      legalName: 'Residencial E2E LTDA',
      // CNPJ e endereço válidos: o repositório reconstrói os value objects na leitura.
      document: '11222333000181',
      address: E2E_ADDRESS,
    },
  });
  const block = await prisma.block.create({
    data: { condominiumId: condominium.id, name: E2E_BLOCK_NAME },
  });

  const moradorRoleId = await createRole(
    prisma,
    condominium.id,
    SYSTEM_ROLES.morador,
    DEFAULT_CONDOMINIUM_ROLES[SYSTEM_ROLES.morador],
  );
  const sindicoRoleId = await createRole(
    prisma,
    condominium.id,
    SYSTEM_ROLES.sindico,
    DEFAULT_CONDOMINIUM_ROLES[SYSTEM_ROLES.sindico],
  );
  const administradorRoleId = await createRole(
    prisma,
    condominium.id,
    SYSTEM_ROLES.administrador,
    DEFAULT_CONDOMINIUM_ROLES[SYSTEM_ROLES.administrador],
  );
  const systemRoleId = await createRole(
    prisma,
    condominium.id,
    E2E_SYSTEM_ROLE_NAME,
    [PERMISSIONS.spaceRead],
    true,
  );

  const morador = await createAccount(prisma, {
    tenantId: tenant.id,
    condominiumId: condominium.id,
    email: E2E_EMAIL,
    fullName: E2E_PERSON_NAME,
    roleId: moradorRoleId,
  });
  // O síndico do E2E também é o administrador do cliente: os testes de papéis e membros precisam
  // de role.manage, que o síndico sozinho não tem (ADR-0030).
  const sindico = await createAccount(prisma, {
    tenantId: tenant.id,
    condominiumId: condominium.id,
    email: E2E_SINDICO_EMAIL,
    fullName: 'Síndico E2E',
    roleId: sindicoRoleId,
  });
  await prisma.membershipRole.create({
    data: { membershipId: sindico.membershipId, roleId: administradorRoleId },
  });
  await createAccount(prisma, {
    tenantId: tenant.id,
    condominiumId: condominium.id,
    email: E2E_REQUESTER_EMAIL,
    fullName: 'Solicitante E2E',
    roleId: moradorRoleId,
  });

  // Segundo tenant para provar que o contexto de condomínio não atravessa fronteira.
  const otherTenant = await prisma.tenant.create({ data: { name: E2E_OTHER_TENANT_NAME } });
  const otherCondominium = await prisma.condominium.create({
    data: {
      tenantId: otherTenant.id,
      name: 'Residencial Outro E2E',
      legalName: 'Residencial Outro E2E LTDA',
      document: '11444777000161',
      address: E2E_ADDRESS,
    },
  });
  await createAccount(prisma, {
    tenantId: otherTenant.id,
    condominiumId: otherCondominium.id,
    email: E2E_OTHER_TENANT_EMAIL,
    fullName: 'Morador Outro Tenant',
  });

  const platformUserId = await createPlatformAdmin(prisma);

  return {
    tenantId: tenant.id,
    platformUserId,
    condominiumId: condominium.id,
    blockId: block.id,
    personId: morador.personId,
    userId: morador.userId,
    moradorRoleId,
    sindicoRoleId,
    administradorRoleId,
    systemRoleId,
    otherCondominiumId: otherCondominium.id,
  };
}

// Admin de plataforma não tem membership em condomínio: o papel global vai direto no usuário
// (user_roles), como manda o ADR-0009.
async function createPlatformAdmin(prisma: PrismaClient): Promise<string> {
  const tenant = await prisma.tenant.create({ data: { name: E2E_PLATFORM_TENANT_NAME } });
  const person = await prisma.person.create({
    data: { tenantId: tenant.id, fullName: 'Admin Plataforma E2E' },
  });
  const user = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      personId: person.id,
      email: E2E_PLATFORM_EMAIL,
      status: 'ACTIVE',
      passwordHash: await new Argon2PasswordHasher().hash(E2E_PASSWORD),
    },
  });

  const existing = await prisma.role.findFirst({
    where: { condominiumId: null, name: PLATFORM_ADMIN_ROLE.name },
  });
  const role =
    existing ??
    (await prisma.role.create({ data: { name: PLATFORM_ADMIN_ROLE.name, isSystemDefault: true } }));
  const permissions = await prisma.permission.findMany({
    where: { key: { in: [...PLATFORM_ADMIN_ROLE.permissions] } },
  });
  await prisma.rolePermission.createMany({
    data: permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id })),
    skipDuplicates: true,
  });
  await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });

  return user.id;
}

// Os testes leem o que o globalSetup semeou em vez de resemear: arquivos rodam em paralelo e
// recriar o tenant no meio da execução derrubaria as sessões dos outros arquivos.
export async function loadAuthFixtures(prisma: PrismaClient): Promise<AuthFixtures> {
  const tenant = await prisma.tenant.findFirstOrThrow({ where: { name: E2E_TENANT_NAME } });
  const condominium = await prisma.condominium.findFirstOrThrow({
    where: { tenantId: tenant.id, name: E2E_CONDOMINIUM_NAME },
  });
  const otherTenant = await prisma.tenant.findFirstOrThrow({
    where: { name: E2E_OTHER_TENANT_NAME },
  });
  const otherCondominium = await prisma.condominium.findFirstOrThrow({
    where: { tenantId: otherTenant.id },
  });
  const block = await prisma.block.findFirstOrThrow({
    where: { condominiumId: condominium.id, name: E2E_BLOCK_NAME },
  });
  const user = await prisma.user.findUniqueOrThrow({ where: { email: E2E_EMAIL } });
  const platformUser = await prisma.user.findUniqueOrThrow({
    where: { email: E2E_PLATFORM_EMAIL },
  });

  const roleId = async (name: string): Promise<string> =>
    (await prisma.role.findFirstOrThrow({ where: { condominiumId: condominium.id, name } })).id;

  return {
    tenantId: tenant.id,
    platformUserId: platformUser.id,
    condominiumId: condominium.id,
    blockId: block.id,
    personId: user.personId,
    userId: user.id,
    moradorRoleId: await roleId(SYSTEM_ROLES.morador),
    sindicoRoleId: await roleId(SYSTEM_ROLES.sindico),
    administradorRoleId: await roleId(SYSTEM_ROLES.administrador),
    systemRoleId: await roleId(E2E_SYSTEM_ROLE_NAME),
    otherCondominiumId: otherCondominium.id,
  };
}
