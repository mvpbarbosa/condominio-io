import { prepareE2EDatabase } from '../../../api/test/e2e/support/environment';
import { createPrisma, seedAuthFixtures } from '../../../api/test/e2e/support/fixtures';

// Os mesmos dados do E2E da API: migrations aplicadas no banco que a API vai usar e o seed dos
// fluxos autenticados.
export default async function globalSetup(): Promise<void> {
  await prepareE2EDatabase();

  const prisma = createPrisma();
  try {
    await seedAuthFixtures(prisma);
  } finally {
    await prisma.$disconnect();
  }
}
