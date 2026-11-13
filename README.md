# Condomín.io

SaaS multi-tenant de gestão de condomínios: identidade e acesso, onboarding por convite,
condomínios/blocos/unidades, pessoas e vínculos, veículos, espaços reserváveis, reservas,
comunicados com imagens, notificações, solicitações e auditoria.

Para quem usa o sistema: [manual do usuário](docs/manual/README.md), com as telas e GIFs de cada
fluxo.

Arquitetura: **Modular Monolith** com camadas Presentation → Application → Domain ← Infrastructure.

## Stack

| Camada          | Tecnologia                                       |
| --------------- | ------------------------------------------------ |
| API             | NestJS 11, TypeScript 5.9, Node.js 24 LTS        |
| Frontend        | Next.js 16, React 19, Tailwind 4, TanStack Query |
| Persistência    | PostgreSQL 17, Prisma                            |
| Filas / cache   | Redis 7, BullMQ                                  |
| Testes          | Vitest (unit + integration), Playwright (E2E)    |
| Qualidade       | ESLint, Prettier, Husky, lint-staged, commitlint |
| CI              | GitHub Actions                                   |
| Observabilidade | OpenTelemetry (OTLP), Jaeger local               |

Motivos das versões: [ADR-0001](docs/adr/0001-monorepo-e-stack.md).

## Estrutura

```
condominio-io/
├── apps/
│   ├── api/                 ← backend NestJS
│   │   ├── prisma/          ← schema, migrations, seed e o comando do primeiro admin
│   │   ├── src/
│   │   │   ├── core/        ← infraestrutura transversal (health, ...)
│   │   │   └── modules/     ← bounded contexts (identity, reservation, ...)
│   │   └── test/
│   │       ├── integration/
│   │       └── e2e/
│   └── web/                 ← frontend Next.js (telas e sessão no servidor)
│       ├── src/app/         ← páginas e rotas /api do BFF
│       └── test/            ← unit (Vitest), e2e (Playwright) e manual (capturas do manual)
├── docs/                    ← documentação técnica + ADRs + manual do usuário + fontes (.docx)
├── scripts/git/             ← validações usadas pelos git hooks
├── .claude/                 ← agents e skills do projeto
├── .github/                 ← CI e template de PR
└── docker-compose.yml       ← Postgres, Redis, Jaeger e Mailpit (caixa de email) locais
```

## Começando

```bash
npm ci
cp apps/api/.env.example apps/api/.env
docker compose up -d
npm run prisma:migrate:deploy --workspace @condominio/api
npm run prisma:seed --workspace @condominio/api
npm run start:dev --workspace @condominio/api   # API em http://localhost:3000
npm run dev --workspace @condominio/web         # telas em http://localhost:3001
```

Instalação nova não tem nenhuma conta: crie o primeiro admin da plataforma com
`npm run platform:admin --workspace @condominio/api` e siga o primeiro acesso em
[docs/09-local-setup.md](docs/09-local-setup.md#primeiro-acesso).

## Telas

O menu mostra a cada pessoa só o que as permissões do papel dela permitem (ADR-0009).

| Perfil              | O que faz pela tela                                                                                                                                                                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Morador             | Painel, reservas (pedir e cancelar), comunicados, notificações, veículos das próprias unidades, pedidos de alteração dos próprios dados e troca e recuperação de senha                                                                                   |
| Síndico             | Além disso: aprovar reservas e pedidos, publicar comunicados com imagens, estrutura (blocos, unidades geradas em lote, exclusão e vagas), moradores com convite, espaços (blocos ou dia inteiro, exceções e bloqueios), convites e a trilha de auditoria |
| Administrador       | Tudo do síndico, mais membros (papéis, suspensão e link de nova senha) e papéis                                                                                                                                                                          |
| Admin da plataforma | Planos, clientes, assinaturas, condomínios e o convite do primeiro administrador                                                                                                                                                                         |

## Comandos

| Comando                      | O que faz                                        |
| ---------------------------- | ------------------------------------------------ |
| `npm run lint`               | ESLint em todo o monorepo                        |
| `npm run typecheck`          | `tsc --noEmit` em todos os workspaces            |
| `npm run test:unit`          | Testes unitários (Vitest)                        |
| `npm run test:integration`   | Testes de integração (Vitest + Postgres)         |
| `npm run test:e2e`           | Build + testes E2E (Playwright)                  |
| `npm run build`              | Build de todos os workspaces                     |
| `npm run format`             | Prettier em todo o repositório                   |
| `npm run manual -w apps/web` | Refaz as capturas e GIFs do manual (docs/manual) |

## Documentação

1. [Domain Model](docs/01-domain-model.md)
2. [ERD](docs/02-erd.md)
3. [Arquitetura](docs/03-architecture.md)
4. [API](docs/04-api.md)
5. [Estratégia de testes](docs/05-testing-strategy.md)
6. [Observabilidade](docs/06-observability.md)
7. [Plano de desenvolvimento](docs/07-development-plan.md)
8. [Workflow de engenharia](docs/08-engineering-workflow.md)
9. [Setup local](docs/09-local-setup.md)
10. [ADRs](docs/adr/README.md)
11. [Manual do usuário](docs/manual/README.md)

## Contribuindo

Toda mudança segue o fluxo `branch com prefixo → commits semânticos → PR para dev`.
Leia [docs/08-engineering-workflow.md](docs/08-engineering-workflow.md) antes do primeiro commit.
