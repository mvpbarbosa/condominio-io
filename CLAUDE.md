# Condomín.io — Instruções de projeto

SaaS multi-tenant de gestão de condomínios. Modular Monolith em monorepo (npm workspaces).
Backend (`apps/api`): NestJS 11 + TypeScript 5.9 + Prisma + PostgreSQL 17 + Redis + BullMQ.
Frontend (`apps/web`): Next.js 16 + React 19 + TypeScript + Tailwind 4 + componentes no padrão
shadcn/ui + TanStack Query, com a sessão no servidor do Next (ADR-0023).
Testes: Vitest (unit/integration) + Playwright (E2E).
Observabilidade: OpenTelemetry (logs/metrics/traces) desde o MVP.
Versões e motivos: `docs/adr/0001-monorepo-e-stack.md`.

## Documentação (ler antes de codificar)

| Doc                               | Conteúdo                                                                     |
| --------------------------------- | ---------------------------------------------------------------------------- |
| `docs/01-domain-model.md`         | Entities, Value Objects, Aggregates, Policies, Specifications, Domain Events |
| `docs/02-erd.md`                  | ERD (Mermaid) + notas de cardinalidade                                       |
| `apps/api/prisma/schema.prisma`   | Schema real do banco                                                         |
| `docs/03-architecture.md`         | Camadas, módulos, multi-tenancy                                              |
| `docs/04-api.md`                  | Contratos REST, códigos de erro, paginação                                   |
| `docs/05-testing-strategy.md`     | Estratégia de testes, fluxos E2E oficiais                                    |
| `docs/06-observability.md`        | Logs, métricas, traces obrigatórios                                          |
| `docs/07-development-plan.md`     | Fases, Definition of Done                                                    |
| `docs/08-engineering-workflow.md` | Git flow, branches, commits, hooks, PRs, CI                                  |
| `docs/09-local-setup.md`          | Setup local e comandos                                                       |
| `docs/adr/`                       | Decisões de arquitetura registradas (ADRs)                                   |

## Ordem de trabalho obrigatória

```
Requisito → Regra de negócio → Domain Model → Entities/VOs/Aggregates
→ Cardinalidades/Constraints/Indexes → ERD → Prisma Schema → Migration
→ Module boundaries → Use Cases → Policies/Specifications → Repositories
→ Domain Events → API → Implementação → Unit tests → Integration tests
→ Playwright → Observability → CI/CD
```

Não pule direto para código. Se uma decisão de domínio não estiver documentada,
pare, explique a questão, proponha alternativas com o impacto de cada uma, recomende
uma — e aguarde confirmação quando a escolha alterar o domínio de forma significativa.

## Regra absoluta

Nunca modifique uma regra de negócio para facilitar a implementação. Em caso de
conflito entre requisito, arquitetura, banco e implementação: pare e explique o
conflito em vez de decidir silenciosamente.

## Workflow Git (resumo — detalhes em `docs/08-engineering-workflow.md`)

- `master` ← `dev` ← `<prefixo>/<descricao>` (feat, fix, docs, refactor, test, chore, ci, build, perf, style, revert).
- Nunca commitar/pushar direto em `master` ou `dev`: toda mudança entra por PR para `dev`.
- Commits seguem Conventional Commits (validados por commitlint).
- **Nenhum commit ou PR pode ter autoria ou co-autoria do Claude** (sem `Co-Authored-By`,
  sem "Generated with Claude Code"). Commits usam apenas a identidade git do desenvolvedor.
- Hooks: `pre-commit` = branch check + lint-staged + typecheck + unit + build;
  `pre-push` = integration + E2E. Nunca usar `--no-verify`.
- Documentação técnica é atualizada no mesmo PR da mudança; decisões novas viram ADR.

## Três áreas que exigem cuidado redobrado

1. **Multi-tenancy** — nenhum acesso sem a cadeia User → Membership ativa →
   Permission → resource pertence ao tenant/condomínio.
2. **Reserva / disponibilidade / concorrência** — validação de aplicação **e**
   constraint de exclusão no Postgres (`apps/api/prisma/migrations_manual/001_reservation_no_overlap.sql`)
   como fonte final de verdade.
3. **Pessoas ↔ Unidades ↔ Permissões** — histórico nunca é apagado
   (`PersonUnit.endDate`), pessoa não pode ser residente de duas unidades ao mesmo
   tempo.

## Agents disponíveis (`.claude/agents/`)

| Agent                  | Quando usar                                                     |
| ---------------------- | --------------------------------------------------------------- |
| `domain-architect`     | Nova regra de negócio, entidade, aggregate, policy, event       |
| `database-architect`   | Mudança em `apps/api/prisma/schema.prisma`, migrations, índices |
| `backend-engineer`     | Implementar módulos/use cases/controllers NestJS                |
| `frontend-engineer`    | Telas Next.js consumindo a API                                  |
| `qa-engineer`          | Testes unit/integration/E2E                                     |
| `devops-observability` | Docker, CI/CD, jobs BullMQ, OpenTelemetry                       |
| `security-reviewer`    | Revisão de auth, tenant isolation, dados pessoais, IDOR         |

Fluxo recomendado por feature: `domain-architect` → `database-architect` →
`backend-engineer` (+ `condominio-use-case` skill) → `qa-engineer` →
`frontend-engineer` → `security-reviewer` antes do merge.

## Skills disponíveis (`.claude/skills/`)

- `condominio-use-case` — criar/alterar um Use Case seguindo o padrão do projeto.
- `condominio-prisma-migration` — alterar schema e gerar migration com segurança.
- `condominio-reservation-policy` — adicionar/alterar regra de reserva como Policy,
  nunca hardcoded.
- `condominio-domain-event` — adicionar evento de domínio e seus consumidores.
- `condominio-e2e-playwright` — escrever teste E2E reaproveitando fixtures.
- `condominio-module-scaffold` — criar um bounded context novo com a estrutura certa.

## Convenções de código e testes

- Código da API em `apps/api/src`: `core/` (infra transversal: config, logging, errors,
  validation, database, redis, health, openapi) e `modules/<bounded-context>/` (estrutura em
  camadas de `docs/03-architecture.md`).
- Configuração: toda variável nova entra em `core/config/env.validation.ts`, `.env.example` e
  docs/09. Injete `ConfigService<EnvironmentVariables, true>`, nunca leia `process.env` direto.
- Erros HTTP: lance `HttpException` com `{ code, message }` quando houver `code` de negócio; o
  filtro global monta o envelope. Nunca exponha mensagem interna em 5xx. Ver ADR-0005.
- Rota escopada a condomínio usa `JwtAuthGuard`, `CondominiumContextGuard` e `PermissionsGuard` com
  `@RequirePermissions`, e o cliente envia `X-Condominium-Id` (rota aninhada usa o parâmetro
  `condominiumId` do path). Rota de plataforma usa `PlatformPermissionsGuard`. Permissões saem do
  catálogo em `identity/domain/permissions.ts`. Ver ADR-0009 e ADR-0011.
- Listagem usa o helper de `core/pagination` (`PageQueryDto`, `parseSort` com allowlist), um único
  DTO de query por handler. Ver ADR-0011.
- Regra de reserva é policy pura em `reservation/domain/policies/`, uma por arquivo, lendo só a
  configuração do espaço; violação é `ReservationPolicyViolationError` com regra e campo (422).
  Reserva ocupa exatamente um horário da grade (`Space.offersSlot`): bloco da duração no modo
  `FIXED`, a faixa inteira no `FULL_PERIOD`, e faixa com fim antes do início termina no dia
  seguinte (ADR-0033). Ver ADR-0014 e a skill
  `condominio-reservation-policy`. Toda gravação em `reservations` passa por
  `PrismaReservationRepository.save`, que pega a trava de transação do espaço antes de escrever.
  Ver ADR-0018.
- Hora local e "hoje" usam o fuso do condomínio, que chega em `CondominiumAccess.timezone`; conversão
  em `shared/domain/local-time.ts`, nunca pelo fuso do servidor. Ver ADR-0013.
- Trabalho periódico é job BullMQ: a fila entra no catálogo `core/queues/queue-names.ts`, o
  processor fica no módulo dono com listener de `error`, e o use case chamado é idempotente. Ver
  ADR-0015.
- Mudança que pode tirar `role.manage` de alguém (papéis do membro, suspensão, permissões do papel)
  roda em transação, pega `MembershipRepository.lockAdministration` e passa por
  `assertAdministrativeCapacity` (RN-065). Ver ADR-0020.
- Papéis padrão: o administrador tem todas as permissões do condomínio e o síndico todas menos
  `role.manage`; a plataforma convida o primeiro administrador. Todo convite exige CPF, e o CPF
  decide a pessoa (um acesso por pessoa). Ver ADR-0030 e ADR-0031.
- Estrutura: condomínio com bloco não tem unidade sem bloco, e o primeiro bloco recebe as que
  existiam. Criar bloco ou unidade e mudar unidade de bloco pegam `UnitRepository.lockStructure` na
  transação. Ver ADR-0029. Unidade só é excluída sem histórico (vínculo, reserva, veículo, vaga ou
  comunicado), e a chave estrangeira segura a corrida. Ver ADR-0034.
- Imagem de comunicado: chega em binário em `POST /communications/:id/images` (só os tipos de
  imagem têm parser binário), é conferida pela assinatura do arquivo, fica em base64 em
  `communication_images` e só muda no rascunho, sob a trava do comunicado. Ver ADR-0032.
- Garagem: vaga é estrutura do condomínio (`condominium.manage` cria e liga, `unit.read` lê);
  veículo segue o vínculo aberto com a unidade, e quem tem `resident.update` gere os de todas as
  unidades. Ver ADR-0022.
- Tenant que não está ativo não abre sessão nem usa condomínio: login, refresh e aceite consultam
  `TenantAccess`, e `findCondominiumAccess` filtra pelo tenant ativo. Rota nova que emite sessão ou
  resolve acesso segue a mesma regra. Ver ADR-0021.
- Auditoria consome eventos de domínio em `audit/infrastructure/audit-events.listener.ts`: ação
  auditável nova é um evento com handler ali, nunca uma chamada dentro do use case. Ator e
  `requestId` vêm de `RequestContext` (`core/context`); processor de job abre contexto próprio
  `job:<nome>:<id>`. Ver ADR-0019.
- Módulo que precisa de entidade de outro contexto declara um port próprio (ex.: `PersonDirectory`,
  `UnitDirectory`) e o adaptador de infraestrutura usa o repositório exportado pelo módulo dono.
  Ver ADR-0011 e ADR-0012.
- Email sai pela porta `MAIL_SENDER` (`shared/application/mail-sender.ts`), nunca pelo `nodemailer`
  direto; sem `SMTP_HOST` nada é enviado. Link em email aponta para `APP_URL` e leva token opaco
  guardado só como hash. Ver ADR-0028. Link de nova senha sai sempre por `PasswordResetIssuer`
  (pedido da pessoa ou da administração, mesmo limite por conta); a administração nunca vê link nem
  senha. Ver ADR-0035.
- Sessão: access token JWT curto (só usuário e tenant nas claims) e refresh token opaco com rotação, família e detecção de reuso. Ver ADR-0008.
- Use case que escreve em mais de uma tabela roda dentro de `TransactionRunner`, e os repositórios
  usam `PrismaService.client()` para seguir a transação corrente. Eventos de domínio são publicados
  por `DomainEventPublisher` depois do commit, com o nome prefixado pelo módulo. Ver ADR-0010.
- Frontend: o navegador fala só com `/api/session` e `/api/proxy/*` do próprio Next; token nunca
  vai para o JavaScript da página. Chamada escopada passa `condominiumId` para `api()`, que manda o
  `X-Condominium-Id`. Mensagem de erro sai do `code` da API em `lib/api/client.ts`, em português.
  Hora aparece no fuso do condomínio (`membership.timezone`). Ver ADR-0023.
- Frontend: campo com formato (CPF, CNPJ, CEP, telefone, placa, valor) usa `MaskedInput` com a
  máscara de `lib/masks.ts` e manda só os dígitos; mutation que grava declara `meta.success` para o
  aviso de sucesso; lista usa `ListStatus` e `RetryAlert`, para falha não parecer vazia. Ver
  ADR-0026.
- Frontend: as páginas têm CSP com nonce (`src/proxy.ts`); nada de `style` inline,
  `dangerouslySetInnerHTML` ou script de outra origem, e página nova precisa ser dinâmica. Ver
  ADR-0027.
- Comentários só para explicar um porquê não óbvio. Não use travessão em código, docs ou commits.
- Prisma 7: client gerado em `apps/api/src/generated/prisma` (não versionado; `npm install` e
  `npm run prisma:generate` regeram). Repositories recebem `PrismaService` de `core/database`.
- Banco: snake_case, `timestamptz`, constraints fora do Prisma no SQL das migrations —
  ver `docs/adr/0004-convencoes-de-banco-e-prisma-7.md` e skill `condominio-prisma-migration`.
- A camada `domain/` não importa `@nestjs/*` nem `@prisma/*` — o ESLint bloqueia.
- Testes: `*.spec.ts` ao lado do código (unit), `apps/api/test/integration/**/*.int-spec.ts`
  (integration), `apps/api/test/e2e/**/*.e2e.ts` (Playwright).

## Anti-overengineering

Preparar o domínio para o futuro (financeiro, portaria, assembleias) não significa
implementar tudo agora. Só introduza abstração quando ela reduz risco real ou
sustenta uma decisão já tomada nos docs. Ver `docs/source/05-decisoes-e-roadmap.docx`
(seção "Anti-overengineering") para o raciocínio original.
