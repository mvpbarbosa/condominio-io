-- Chave do evento de origem: reprocessar o mesmo evento não duplica notificação do usuário (ADR-0017).
-- A tabela ainda não tinha linhas, por isso a coluna nasce obrigatória sem default.
-- DropIndex
DROP INDEX "notifications_user_id_idx";

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "source_key" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_user_id_source_key_key" ON "notifications"("user_id", "source_key");

