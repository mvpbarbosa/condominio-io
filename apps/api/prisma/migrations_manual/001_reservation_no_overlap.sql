-- Aplicado dentro da migration inicial (prisma/migrations/*_init/migration.sql), logo após a
-- criação da tabela reservations. Prisma não expressa EXCLUDE nem CHECK constraints; este
-- arquivo é a referência canônica — toda migration que recriar `reservations` deve reaplicá-lo.

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Invariante do VO DateRange (docs/01-domain-model.md §3): fim estritamente depois do início.
ALTER TABLE reservations
  ADD CONSTRAINT reservations_period_valid CHECK (end_at > start_at);

-- RN-039/040: duas reservas ativas do mesmo espaço não podem se sobrepor.
-- Intervalo semiaberto [start_at, end_at): uma reserva que termina às 22:00 não conflita com
-- outra que começa às 22:00. timestamptz → tstzrange (ADR-0004).
ALTER TABLE reservations
  ADD CONSTRAINT reservations_no_overlap
  EXCLUDE USING gist (
    space_id WITH =,
    tstzrange(start_at, end_at, '[)') WITH &&
  )
  WHERE (status IN ('PENDING', 'CONFIRMED'));

-- Efeito: INSERT/UPDATE que resulte em duas reservas ativas sobrepostas no mesmo espaço é
-- rejeitado com exclusion_violation (SQLSTATE 23P01). O repository traduz esse erro para o
-- domain error RESERVATION_CONFLICT (docs/04-api.md).
--
-- Toda gravação em reservations pega antes a trava de transação do espaço
-- (pg_advisory_xact_lock). Sem ela, duas inserções simultâneas podem se esperar na checagem desta
-- constraint e uma sai com deadlock (40P01) em vez de 23P01 (ADR-0018).
