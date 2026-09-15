-- Aplicado dentro da migration inicial (prisma/migrations/20260915000000_init), após os índices
-- gerados pelo Prisma. O Postgres trata NULL como distinto em índices únicos por padrão; nestas
-- chaves a coluna nula faz parte da identidade e duplicatas não podem existir (ADR-0004, C5).
-- Os nomes dos índices são mantidos para que o Prisma continue reconhecendo os @@unique.
-- Requer PostgreSQL 15+.

-- Unidade sem bloco (block_id nulo) não pode repetir identificador no mesmo condomínio.
DROP INDEX "units_condominium_id_block_id_identifier_key";
CREATE UNIQUE INDEX "units_condominium_id_block_id_identifier_key"
  ON "units" ("condominium_id", "block_id", "identifier") NULLS NOT DISTINCT;

-- Role global (condominium_id nulo) não pode repetir nome.
DROP INDEX "roles_condominium_id_name_key";
CREATE UNIQUE INDEX "roles_condominium_id_name_key"
  ON "roles" ("condominium_id", "name") NULLS NOT DISTINCT;
