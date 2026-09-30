-- AlterTable
-- updated_at entra com default só para preencher linhas existentes; o default sai em seguida porque
-- quem mantém a coluna é o Prisma (@updatedAt).
ALTER TABLE "parking_spaces" ADD COLUMN     "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "parking_spaces" ALTER COLUMN "updated_at" DROP DEFAULT;

-- CreateIndex
CREATE INDEX "parking_spaces_unit_id_idx" ON "parking_spaces"("unit_id");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_unit_id_plate_key" ON "vehicles"("unit_id", "plate");
