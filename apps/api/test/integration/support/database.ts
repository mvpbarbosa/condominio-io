import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../src/generated/prisma/client';

// Banco dedicado a testes — nunca apontar para o banco de desenvolvimento, staging ou produção.
export const TEST_DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  'postgresql://condominio:condominio@localhost:5432/condominio_test';

export function createTestPrisma(): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: TEST_DATABASE_URL }) });
}

export async function truncateAllTables(prisma: PrismaClient): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;

  // Nomes vêm do catálogo do próprio Postgres (não de entrada externa), por isso o SQL dinâmico.
  const list = tables.map(({ tablename }) => `"${tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} CASCADE`);
}
