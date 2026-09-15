# ADR-0004: Convenções de banco e adoção do Prisma 7

- Status: Aceito
- Data: 2026-09-15

## Contexto

O `schema.prisma` entregue na Fase 0 tinha problemas que só apareceram ao prepará-lo para a
primeira migration (aprovados como C2–C4 no planejamento):

- **C2** — nenhum campo tinha `@map`, então as colunas seriam criadas em camelCase
  (`"spaceId"`, `"startAt"`), enquanto a constraint de não sobreposição de reserva usava
  `space_id`/`start_at`. A migration da constraint falharia e a principal defesa contra reserva
  duplicada (RN-039/040) não existiria. Além disso, `DateTime` sem tipo vira `timestamp`
  sem fuso, frágil para reservas com horário.
- **C3** — `Person.cpfHash @unique` era global: o cadastro no Tenant B revelaria que o CPF já
  existe no Tenant A (vazamento cross-tenant de dado pessoal, RN-001/RN-021).
- **C4** — "hash do CPF" sem chave: o espaço de CPFs (~10⁹) permite reverter SHA-256 por força
  bruta em minutos.
- **C5** — índices únicos com coluna anulável (`units [condominium_id, block_id, identifier]`,
  `roles [condominium_id, name]`) aceitam duplicatas quando a coluna é NULL, pois o Postgres trata
  cada NULL como distinto: duas unidades "101" sem bloco no mesmo condomínio, ou duas roles
  globais com o mesmo nome.

Paralelamente, a linha estável do Prisma passou a ser a 7, que remove `url` do datasource,
exige `prisma.config.ts`, driver adapter no `PrismaClient` e trata `extensions` como experimental.

## Decisão

1. **Nomenclatura**: tabelas, colunas e tipos enum em `snake_case` no banco via `@map`/`@@map`;
   o client continua em camelCase.
2. **Tempo**: instantes em `timestamptz(3)` (`@db.Timestamptz(3)`); datas de calendário
   (`birthDate`, `startDate`, `date` de exceção) em `date`. A constraint de reserva usa
   `tstzrange(start_at, end_at, '[)')` — intervalo semiaberto, reservas encostadas não conflitam.
3. **CPF**: unicidade por tenant (`@@unique([tenantId, cpfHash])`) e `cpfHash` calculado como
   **HMAC-SHA256** do CPF normalizado com segredo da aplicação (implementado no VO `CPF` do
   módulo identity; o segredo nunca vai para log nem para o banco).
4. **Constraints fora do Prisma** (`btree_gist`, `EXCLUDE`, `CHECK end_at > start_at`) ficam no
   SQL da migration inicial; `prisma/migrations_manual/` guarda a referência canônica e o
   changelog.
5. **Unicidade com NULL (C5)**: os dois índices são recriados com `NULLS NOT DISTINCT`
   (PostgreSQL 15+) no SQL da migration, mantendo os nomes gerados pelo Prisma. Rejeitada a
   validação apenas na aplicação, que não resiste a requisições concorrentes.
6. **Prisma 7.10**: generator `prisma-client` com saída em `src/generated/prisma` (CommonJS,
   ignorado no git e gerado no install/build), `prisma.config.ts` com `DATABASE_URL`, e
   `PrismaClient` instanciado com `@prisma/adapter-pg`. A conexão é aberta sob demanda, para a
   API subir sem banco (liveness); a verificação de banco fica no readiness.
7. **Overrides de segurança** do CLI do Prisma: `deepmerge-ts ^8` e `mysql2 ^3.24.4`
   (vulnerabilidades altas nas versões transitivas do `prisma@7.10.0`).

## Alternativas consideradas

- **Manter camelCase e reescrever o SQL com identificadores entre aspas**: corrige só a
  constraint; mantém um banco desconfortável para SQL manual, relatórios e ferramentas externas.
- **CPF único global**: facilita detectar a mesma pessoa em dois condomínios, mas viola o
  isolamento entre tenants. Se no futuro houver necessidade (ex. administradoras), vira decisão
  de domínio própria.
- **`extensions = [btree_gist]` no schema**: exige feature experimental do Prisma 7; criar a
  extensão na migration é explícito e estável.

## Consequências

- `docs/01-domain-model.md` e `docs/02-erd.md` refletem a unicidade de CPF por tenant e o HMAC.
- Toda migration nova que recriar `reservations` precisa reaplicar
  `prisma/migrations_manual/001_reservation_no_overlap.sql`.
- O VO `CPF` (Fase 2) depende de uma variável de ambiente secreta para o HMAC; trocá-la invalida
  a busca por CPF existente e exige reprocessamento.
