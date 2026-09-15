# ADR-0001: Monorepo e versões da stack

- Status: Aceito
- Data: 2026-09-15

## Contexto

A Fase 1 (Foundation) prevê backend NestJS e, depois, frontend Next.js no mesmo produto.
Os documentos de discovery definem a stack, mas não fixam versões. Em setembro de 2026 o
ecossistema tem versões novas com compatibilidade parcial entre si:

- NestJS 12 foi lançado, mas `@nestjs/throttler` (rate limiting, obrigatório nas rotas de
  autenticação — ver `security-reviewer`) ainda declara suporte apenas até o Nest 11.
- TypeScript 7 (compilador nativo) é o `latest`, mas o `@nestjs/cli` 11 usa TS 5.9 e o
  `typescript-eslint` aceita no máximo `< 6.1`.
- A tag `latest` do `prisma` aponta para `8.0.0-rc`; a última estável é a 7.10.
- O Node.js local de desenvolvimento era a 25 (não-LTS); Vitest 5 não a declara suportada.

## Decisão

- **Monorepo com npm workspaces**: `apps/api` agora, `apps/web` quando o frontend começar.
  Ferramentas de qualidade (ESLint, Prettier, Husky, commitlint) ficam na raiz.
- **Node.js 24 LTS** (`.nvmrc`, `engines`), usado no CI.
- **NestJS 11** (linha estável com todo o ecossistema necessário compatível).
- **TypeScript ~5.9.3**.
- **Prisma 7.10** (última estável) — adotado no PR de banco.
- **PostgreSQL 17 e Redis 7** via Docker Compose.
- **Override de `multer` para `^2.4.0`**: o `@nestjs/platform-express` 11.2.5 depende de
  `multer@2.2.0`, que tem vulnerabilidades altas de DoS. A correção sugerida pelo `npm audit`
  era migrar para Nest 12 (major); o override mantém a mesma major do multer e zera o alerta.

## Alternativas consideradas

- **NestJS 12**: exigiria `--legacy-peer-deps` para o throttler ou implementar rate limiting
  próprio. Rejeitado — risco sem ganho funcional para o MVP.
- **TypeScript 7**: incompatível com `typescript-eslint` e sem garantia de suporte a
  `emitDecoratorMetadata` usado pela DI do NestJS.
- **Prisma 8 RC**: versão candidata não deve ir para a base de um produto.
- **Repositório só com o backend**: exigiria reorganizar tudo ao iniciar o frontend.

## Consequências

- Revisar a migração para NestJS 12 quando `@nestjs/throttler` publicar suporte (novo ADR).
- Remover o override de `multer` quando o `platform-express` usado já depender de `>= 2.3.0`.
- Todos os caminhos de documentação, agents e skills referenciam `apps/api/...`.
