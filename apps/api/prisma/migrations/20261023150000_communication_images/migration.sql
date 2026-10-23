-- CreateTable
CREATE TABLE "communication_images" (
    "id" TEXT NOT NULL,
    "communication_id" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "communication_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "communication_images_communication_id_idx" ON "communication_images"("communication_id");

-- AddForeignKey
ALTER TABLE "communication_images" ADD CONSTRAINT "communication_images_communication_id_fkey" FOREIGN KEY ("communication_id") REFERENCES "communications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Tipo e tamanho conferidos também no banco: o domínio só aceita JPEG, PNG e WebP de até 1 MB
-- (ADR-0032), e o base64 não pode passar do que esse tamanho gera.
ALTER TABLE "communication_images" ADD CONSTRAINT "communication_images_content_type_check"
  CHECK ("content_type" IN ('image/jpeg', 'image/png', 'image/webp'));
ALTER TABLE "communication_images" ADD CONSTRAINT "communication_images_size_check"
  CHECK ("size_bytes" BETWEEN 1 AND 1048576 AND length("data") <= 1398104);
