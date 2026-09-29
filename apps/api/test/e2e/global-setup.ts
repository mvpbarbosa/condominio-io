import { execSync } from 'node:child_process';
import { createPrisma, DATABASE_URL, seedAuthFixtures } from './support/fixtures';

// Aplica as migrations no banco que a API vai usar e semeia os dados dos fluxos autenticados.
export default async function globalSetup(): Promise<void> {
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL },
  });

  const prisma = createPrisma();
  try {
    await seedAuthFixtures(prisma);
  } finally {
    await prisma.$disconnect();
  }
}
