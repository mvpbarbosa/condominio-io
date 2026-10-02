-- AlterTable
-- updated_at entra com default só para preencher linhas existentes; o default sai em seguida porque
-- quem mantém a coluna é o Prisma (@updatedAt), e manter o default seria drift do schema.
ALTER TABLE "plans" ADD COLUMN     "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "plans" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "subscriptions" ALTER COLUMN "updated_at" DROP DEFAULT;

-- CreateIndex
CREATE UNIQUE INDEX "plans_name_key" ON "plans"("name");

-- ─── Manual: Prisma não expressa índice único parcial ───
-- No máximo uma assinatura não cancelada por tenant: duas criações simultâneas não abrem duas
-- (ADR-0021).
CREATE UNIQUE INDEX "subscriptions_one_open_per_tenant"
  ON "subscriptions" ("tenant_id")
  WHERE ("status" <> 'CANCELLED');
