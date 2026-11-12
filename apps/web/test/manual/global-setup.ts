import { createPrisma, removeTenantById } from '../../../api/test/e2e/support/fixtures';
import e2eSetup from '../e2e/global-setup';
import { MANUAL_CLIENT, MANUAL_PLAN } from './story';

// O manual roda na mesma pilha do E2E: o seed das contas de teste (a da plataforma é quem abre o
// cliente) e, além dele, a limpeza do condomínio que a geração anterior deixou.
export default async function globalSetup(): Promise<void> {
  await e2eSetup();
  const prisma = createPrisma();
  try {
    const leftovers = await prisma.tenant.findMany({
      where: { name: MANUAL_CLIENT },
      select: { id: true },
    });
    for (const { id } of leftovers) {
      await removeTenantById(prisma, id);
    }
    await prisma.plan.deleteMany({ where: { name: MANUAL_PLAN } });
  } finally {
    await prisma.$disconnect();
  }
}
