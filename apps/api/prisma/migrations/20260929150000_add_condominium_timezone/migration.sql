-- Horário de espaço é hora local do condomínio; o fuso IANA converte para instante (ADR-0013).
-- AlterTable
ALTER TABLE "condominiums" ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo';
