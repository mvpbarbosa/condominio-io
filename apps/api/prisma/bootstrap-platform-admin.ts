import { PrismaPg } from '@prisma/adapter-pg';
import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client';
import { Argon2PasswordHasher } from '../src/modules/identity/infrastructure/crypto/argon2-password-hasher';
import { InvalidValueError } from '../src/shared/domain/domain-error';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from '../src/shared/domain/value-objects/password';
import { bootstrapPlatformAdmin, type PlatformAdminOutcome } from './platform-admin';

const OUTCOMES: Record<PlatformAdminOutcome, string> = {
  created: 'admin da plataforma criado; entre com o email e a senha informados',
  'role-granted': 'conta já existia; papel de admin da plataforma concedido, senha mantida',
  unchanged: 'conta já era admin da plataforma; nada mudou',
};

async function main(): Promise<void> {
  const { DATABASE_URL, PLATFORM_ADMIN_EMAIL, PLATFORM_ADMIN_NAME, PLATFORM_ADMIN_PASSWORD } =
    process.env;
  if (!DATABASE_URL || !PLATFORM_ADMIN_EMAIL || !PLATFORM_ADMIN_NAME || !PLATFORM_ADMIN_PASSWORD) {
    throw new Error(
      'Defina DATABASE_URL, PLATFORM_ADMIN_EMAIL, PLATFORM_ADMIN_NAME e PLATFORM_ADMIN_PASSWORD',
    );
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: DATABASE_URL }) });
  try {
    const outcome = await bootstrapPlatformAdmin(prisma, new Argon2PasswordHasher(), {
      email: PLATFORM_ADMIN_EMAIL,
      fullName: PLATFORM_ADMIN_NAME,
      password: PLATFORM_ADMIN_PASSWORD,
    });
    console.log(OUTCOMES[outcome]);
  } finally {
    await prisma.$disconnect();
  }
}

// Aponta a variável do ambiente em vez do campo interno do value object.
function invalidMessage(error: InvalidValueError): string {
  if (error.field === 'email') return 'PLATFORM_ADMIN_EMAIL não tem formato de email';
  if (error.field === 'fullName') return 'PLATFORM_ADMIN_NAME com tamanho fora do permitido';
  if (error.field === 'password') {
    return `PLATFORM_ADMIN_PASSWORD (a senha) precisa ter de ${MIN_PASSWORD_LENGTH} a ${MAX_PASSWORD_LENGTH} caracteres`;
  }
  return error.message;
}

main().catch((error: unknown) => {
  console.error(
    error instanceof InvalidValueError
      ? invalidMessage(error)
      : error instanceof Error
        ? error.message
        : 'falha ao criar o admin da plataforma',
  );
  process.exitCode = 1;
});
