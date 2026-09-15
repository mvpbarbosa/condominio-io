-- Executar como migration adicional após o `prisma migrate dev` gerar a tabela reservations.
-- Prisma não expressa EXCLUDE constraints nativamente; adicione este SQL em uma migration
-- customizada (prisma migrate dev --create-only, depois cole este conteúdo no .sql gerado).

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE reservations
  ADD CONSTRAINT reservations_no_overlap
  EXCLUDE USING gist (
    space_id WITH =,
    tsrange(start_at, end_at) WITH &&
  )
  WHERE (status IN ('PENDING', 'CONFIRMED'));

-- Efeito: qualquer INSERT/UPDATE que resulte em duas reservas ativas do mesmo espaço
-- com períodos sobrepostos é rejeitado pelo Postgres com erro de exclusion violation
-- (SQLSTATE 23P01). O repository deve capturar esse erro e traduzir para o domain error
-- RESERVATION_CONFLICT (ver docs/04-api.md).
