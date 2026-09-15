# ADR-0002: Estratégia de testes e git hooks

- Status: Aceito
- Data: 2026-09-15

## Contexto

O pedido inicial de desenvolvimento mencionou testes unitários com Playwright, enquanto
`docs/05-testing-strategy.md` define Vitest para unit/integration e Playwright para E2E.
Também foi pedido que tudo seja testado e buildado antes de cada commit — mas testes de
integração e E2E dependem de Docker (Postgres/Redis) e levam minutos.

## Decisão

**Frameworks** (mantida a documentação original):

| Camada      | Ferramenta                                           | Local                               | Padrão de arquivo |
| ----------- | ---------------------------------------------------- | ----------------------------------- | ----------------- |
| Unit        | Vitest                                               | ao lado do código em `apps/api/src` | `*.spec.ts`       |
| Integration | Vitest + Postgres real                               | `apps/api/test/integration`         | `*.int-spec.ts`   |
| E2E         | Playwright (`request` fixture contra a API buildada) | `apps/api/test/e2e`                 | `*.e2e.ts`        |

- Vitest usa `unplugin-swc` para preservar `emitDecoratorMetadata` (DI do NestJS).
- O Playwright sobe `node dist/main.js` numa porta dedicada (3100) e nunca reaproveita um
  servidor já em execução. Até existir frontend, os E2E são de API e não exigem browsers.
- Integration roda com `fileParallelism: false` (banco compartilhado).

**Onde cada camada roda:**

| Momento      | Etapas                                                                        |
| ------------ | ----------------------------------------------------------------------------- |
| `pre-commit` | branch check → lint-staged → typecheck → unit → build                         |
| `pre-push`   | push check → integration → E2E                                                |
| CI (todo PR) | convenções → format/lint/typecheck/unit/build → integration → E2E → segurança |

## Alternativas consideradas

- **Playwright para tudo**: um único runner, mas sem mocks de módulo nativos e mais lento para
  testes de domínio puros; divergia da documentação. Rejeitado pelo responsável do produto.
- **Todas as camadas no `pre-commit`**: máxima segurança local, mas cada commit levaria minutos
  e exigiria Docker ligado, incentivando commits grandes ou `--no-verify`.

## Consequências

- Nenhum commit entra no histórico sem compilar e sem testes unitários passando.
- Push exige Docker ativo assim que houver testes de integração.
- O CI repete todas as camadas — hooks locais não são a única barreira.
