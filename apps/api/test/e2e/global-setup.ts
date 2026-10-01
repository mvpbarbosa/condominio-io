import { prepareE2EDatabase } from './support/environment';
import { createPrisma, seedAuthFixtures } from './support/fixtures';

// Aplica as migrations no banco que a API vai usar e semeia os dados dos fluxos autenticados.
export default async function globalSetup(): Promise<void> {
  await prepareE2EDatabase();

  const prisma = createPrisma();
  try {
    await seedAuthFixtures(prisma);
  } finally {
    await prisma.$disconnect();
  }
}
