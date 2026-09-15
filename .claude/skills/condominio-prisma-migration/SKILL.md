---
name: condominio-prisma-migration
description: Use whenever adding, changing, or removing a model/field/relation in apps/api/prisma/schema.prisma for Condomín.io, or when generating a new migration. Ensures tenant-scoping columns, indexes, and the reservation no-overlap constraint are never lost.
---

# Alterar o schema / criar uma migration no Condomín.io

## Passo a passo

1. **Confirme com o domínio primeiro**: a mudança corresponde a algo em
   `docs/01-domain-model.md`? Se não, isso é uma decisão de domínio pendente — trate
   como tal antes de tocar no schema.
2. Edite `apps/api/prisma/schema.prisma`. Regras fixas do projeto:
   - PK sempre `String @id @default(uuid())`.
   - Toda entidade tenant-scoped tem `tenantId` (direto ou via `condominiumId`) e
     `@@index([tenantId])` / `@@index([condominiumId])`.
   - Entidades mutáveis têm `createdAt @default(now())` e, se editáveis depois da
     criação, `updatedAt @updatedAt`.
   - Onde o domínio exige histórico (ex. `PersonUnit`), nunca modele para hard delete
     — use campo de encerramento (`endDate`) em vez de remover a linha.
   - `@@unique` para toda invariante que o domínio espera (ex. `[tenantId, email]`).
3. Rode `npx prisma format` e `npx prisma validate`.
4. Gere a migration em modo `--create-only` quando a mudança envolver a tabela
   `reservations` ou qualquer coisa que precise de SQL manual:
   ```bash
   npx prisma migrate dev --create-only --name <nome_descritivo>
   ```
5. Se a tabela `reservations` foi recriada ou alterada, **reaplique** a constraint de
   exclusão de sobreposição — copie o conteúdo de
   `apps/api/prisma/migrations_manual/001_reservation_no_overlap.sql` para dentro do `.sql`
   gerado (Prisma não expressa `EXCLUDE USING gist` nativamente).
6. Rode a migration: `npx prisma migrate dev`.
7. Atualize `docs/02-erd.md` (diagrama Mermaid) no mesmo commit — a documentação
   nunca fica defasada.
8. Adicione uma linha em `apps/api/prisma/migrations_manual/CHANGELOG.md` explicando o
   porquê da mudança (não só o "o quê").

## Nunca

- Nunca rode migration direto contra staging/produção fora do pipeline de CI/CD.
- Nunca use `prisma db push` em ambientes com dado real — só para prototipagem local.
- Nunca remova a extensão `btree_gist` ou a constraint de exclusão de reservas sem
  aprovação explícita do `database-architect`/`domain-architect` — é a defesa final
  contra reserva duplicada.
