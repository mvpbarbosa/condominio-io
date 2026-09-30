import { execSync } from 'node:child_process';
import path from 'node:path';
import {
  createPrisma,
  DATABASE_URL,
  seedAuthFixtures,
} from '../../../api/test/e2e/support/fixtures';

// Os mesmos dados do E2E da API: migrations aplicadas no banco que a API vai usar e o seed dos
// fluxos autenticados.
export default async function globalSetup(): Promise<void> {
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    cwd: path.resolve(__dirname, '../../../api'),
    env: { ...process.env, DATABASE_URL },
  });

  const prisma = createPrisma();
  try {
    await seedAuthFixtures(prisma);
  } finally {
    await prisma.$disconnect();
  }
}
