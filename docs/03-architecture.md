# Condomín.io — Documento 04: Architecture

## Camadas (Modular Monolith)

```
Presentation   → Controllers, DTOs, Guards, OpenAPI
Application    → Use Cases, Commands, Queries, Application Services
Domain         → Entities, Value Objects, Policies, Specifications, Domain Events
Infrastructure → Prisma repositories, Redis, BullMQ, external integrations
```

Regra de dependência: `Presentation → Application → Domain ← Infrastructure`.
**Domain nunca importa Prisma, NestJS ou qualquer framework.**

## Módulos (bounded contexts do monolito)

| Módulo          | Responsabilidade                                             | Depende de                         |
| --------------- | ------------------------------------------------------------ | ---------------------------------- |
| `identity`      | Person, User, Membership, Role, Permission, Invitation, Auth | —                                  |
| `condominium`   | Tenant, Condominium, Block, Unit                             | `identity` (para membership)       |
| `people`        | PersonUnit, Request (RESIDENT_*)                             | `identity`, `condominium`          |
| `parking`       | ParkingSpace, Vehicle                                        | `condominium`                      |
| `space`         | Space, Schedule, Exception, Block                            | `condominium`                      |
| `reservation`   | Reservation, Guest, VisitorVehicle                           | `space`, `condominium`, `identity` |
| `communication` | Communication, Audience                                      | `condominium`                      |
| `notification`  | Notification, Delivery, NotificationStrategy                 | consumido por outros via evento    |
| `audit`         | AuditLog                                                     | consumido por outros via evento    |
| `platform`      | Tenant (situação), Plan, Subscription                        | `identity` (guards de plataforma)  |

Comunicação entre módulos é feita por **Domain Events** (in-process event bus do
NestJS/CQRS) sempre que o consumidor não precisa de resposta síncrona (ex.:
`reservation` → `notification`/`audit`). Chamadas síncronas diretas só quando o
caso de uso exige leitura imediata (ex.: `reservation` lê `space` para validar
policy).

## Organização do código (`apps/api/src`)

```
apps/api/src/
├── main.ts          ← bootstrap
├── app.setup.ts     ← prefixo /api/v1 e configuração global compartilhada com os testes
├── app.module.ts
├── core/            ← infraestrutura transversal sem regra de negócio:
│                      config, context, logging, errors, validation, database, events, pagination,
│                      queues, redis, health, openapi, telemetry
├── generated/       ← Prisma Client gerado (não versionado)
├── shared/          ← base de domínio compartilhada (Entity, AggregateRoot, erros, value objects)
└── modules/         ← um diretório por bounded context da tabela acima
```

A regra "Domain nunca importa Prisma/NestJS" é verificada pelo ESLint
(`no-restricted-imports` em `modules/*/domain/**`).

## Cada módulo internamente

```
module/
├── domain/
│   ├── entities/
│   ├── value-objects/
│   ├── policies/
│   ├── specifications/
│   └── events/
├── application/
│   ├── use-cases/
│   ├── dto/
│   └── ports/           (interfaces de repository)
├── infrastructure/
│   ├── prisma/          (implementação de repository)
│   └── persistence-mappers/
└── presentation/
    ├── controllers/
    └── dto/
```

## Multi-tenancy — implementação

- `TenantContext` (request-scoped provider) resolvido no `AuthGuard` a partir do JWT.
- `TenantGuard`/`MembershipGuard` aplicados globalmente, exceto rotas de plataforma e
  autenticação.
- Repositories tenant-scoped **sempre** recebem `tenantId`/`condominiumId` como parâmetro
  obrigatório — não existe método `findById(id)` puro para entidades tenant-scoped, apenas
  `findByIdForCondominium(id, condominiumId)`.
- Testes de integração dedicados garantem que Tenant A nunca lê/escreve dado do Tenant B
  (ver docs/05-testing-strategy.md).

## Stack

Monorepo npm workspaces: `apps/api` (backend) e `apps/web` (frontend).
Frontend: Next.js 16, React 19, TypeScript, TanStack Query, Tailwind 4, componentes no padrão
shadcn/ui, React Hook Form + Zod. O navegador fala só com o servidor do Next, que guarda a sessão em
cookies `httpOnly` e repassa as chamadas para a API ([ADR-0023](adr/0023-frontend-nextjs-e-sessao-no-servidor.md)).
Quando a API não responde, o BFF devolve 503 `API_UNAVAILABLE` sem encerrar a sessão; máscaras,
avisos de sucesso e os estados de carregando, falhou e vazio seguem o
[ADR-0026](adr/0026-feedback-de-tela-erros-mascaras-e-avisos.md). As páginas saem com CSP de nonce
por requisição (`apps/web/src/proxy.ts`), e o proxy recusa `..` no caminho e corpo acima de 3 MB
([ADR-0027](adr/0027-csp-com-nonce-e-limites-do-bff.md)).
Backend: Node.js 24 LTS, NestJS 11, TypeScript 5.9, Prisma 7, PostgreSQL 17, Redis 7, BullMQ.
API: REST, versionada (`/api/v1`), documentada via OpenAPI/Swagger.
Observabilidade: OpenTelemetry (logs/metrics/traces).
Testes: Vitest (unit/integration), Playwright (E2E).
Infra: Docker Compose local; CI via GitHub Actions.

Versões e justificativas: [ADR-0001](adr/0001-monorepo-e-stack.md).
