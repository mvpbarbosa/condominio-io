-- CreateEnum
CREATE TYPE "reservation_mode" AS ENUM ('FIXED', 'FULL_PERIOD');

-- AlterTable
ALTER TABLE "spaces" ADD COLUMN     "reservation_mode" "reservation_mode" NOT NULL DEFAULT 'FIXED',
ALTER COLUMN "reservation_duration" DROP NOT NULL;

-- "Dia inteiro" era a duração de 1440 minutos, que só oferecia horário quando a faixa ia de 00:00
-- a 24:00. Passa a ser o período inteiro da faixa, qualquer que seja o horário (ADR-0033).
UPDATE "spaces" SET "reservation_mode" = 'FULL_PERIOD', "reservation_duration" = NULL
WHERE "reservation_duration" = 1440;

-- Bloco tem duração; período inteiro não tem.
ALTER TABLE "spaces" ADD CONSTRAINT "spaces_reservation_mode_duration_check" CHECK (
  ("reservation_mode" = 'FIXED' AND "reservation_duration" IS NOT NULL)
  OR ("reservation_mode" = 'FULL_PERIOD' AND "reservation_duration" IS NULL)
);
