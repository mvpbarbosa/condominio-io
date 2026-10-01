import type { PrismaClient } from '../src/generated/prisma/client';
import { Person } from '../src/modules/identity/domain/entities/person';
import { PLATFORM_ADMIN_ROLE } from '../src/modules/identity/domain/permissions';
import { Email } from '../src/shared/domain/value-objects/email';
import { Password } from '../src/shared/domain/value-objects/password';
import { PLATFORM_TENANT_ID } from './platform';

export interface PlatformAdminInput {
  email: string;
  fullName: string;
  password: string;
}

export type PlatformAdminOutcome = 'created' | 'role-granted' | 'unchanged';

export class PlatformAdminBootstrapError extends Error {}

// Sem admin da plataforma ninguém cria cliente nem condomínio, e não existe cadastro aberto
// (ADR-0024). Rodar de novo não duplica nada e nunca troca a senha de quem já existe.
export async function bootstrapPlatformAdmin(
  prisma: PrismaClient,
  hasher: { hash(plain: string): Promise<string> },
  input: PlatformAdminInput,
): Promise<PlatformAdminOutcome> {
  const email = Email.create(input.email).value;
  const person = Person.create({ tenantId: PLATFORM_TENANT_ID, fullName: input.fullName });

  const [tenant, role] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: PLATFORM_TENANT_ID } }),
    prisma.role.findFirst({ where: { condominiumId: null, name: PLATFORM_ADMIN_ROLE.name } }),
  ]);
  if (!tenant || !role) {
    throw new PlatformAdminBootstrapError('Rode o seed antes: npx prisma db seed');
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.tenantId !== PLATFORM_TENANT_ID) {
    // Conta de cliente com papel global misturaria os dois lados do ADR-0021.
    throw new PlatformAdminBootstrapError(
      'Este email já é de um cliente da plataforma; o admin precisa de uma conta própria',
    );
  }
  if (existing) {
    const granted = await prisma.userRole.createMany({
      data: [{ userId: existing.id, roleId: role.id }],
      skipDuplicates: true,
    });
    return granted.count > 0 ? 'role-granted' : 'unchanged';
  }

  const passwordHash = await hasher.hash(Password.create(input.password).value);
  await prisma.$transaction(async (tx) => {
    await tx.person.create({
      data: { id: person.id, tenantId: PLATFORM_TENANT_ID, fullName: person.fullName },
    });
    const user = await tx.user.create({
      data: {
        tenantId: PLATFORM_TENANT_ID,
        personId: person.id,
        email,
        status: 'ACTIVE',
        passwordHash,
      },
    });
    await tx.userRole.create({ data: { userId: user.id, roleId: role.id } });
  });
  return 'created';
}
