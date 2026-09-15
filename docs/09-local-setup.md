# Condomín.io — Documento 09: Setup Local

## Pré-requisitos

| Ferramenta        | Versão            | Observação                                                                   |
| ----------------- | ----------------- | ---------------------------------------------------------------------------- |
| Node.js           | 24 LTS (`.nvmrc`) | Versões ímpares (ex. 25) não são LTS; o Vitest 5 emite aviso de engine nelas |
| npm               | 11+               | Vem com o Node                                                               |
| Docker Desktop    | recente           | Postgres e Redis locais; necessário para `pre-push`                          |
| Git               | 2.4x+             | Identidade configurada (`user.name` / `user.email`)                          |
| GitHub CLI (`gh`) | recente           | Opcional — abrir PRs pelo terminal                                           |

## Primeira vez

```bash
git clone <url-do-repositorio> condominio-io
cd condominio-io
npm ci                      # instala dependências e ativa os git hooks (husky)
cp apps/api/.env.example apps/api/.env
docker compose up -d        # Postgres 17 (5432) + Redis 7 (6379)
```

## Rodando a API

```bash
npm run start:dev --workspace @condominio/api
```

- Liveness: `GET http://localhost:3000/health/live`
- Rotas de produto: prefixo `/api/v1` (ver `docs/04-api.md`)

## Testes

```bash
npm run test:unit           # Vitest — rápido, sem dependências externas
npm run test:integration    # Vitest — requer docker compose up
npm run test:e2e            # build + Playwright sobe a API na porta 3100
```

Os testes E2E da API usam o fixture `request` do Playwright e não precisam de navegador.
Quando o frontend existir, rode `npx playwright install` para baixar os browsers.

## Qualidade

```bash
npm run lint
npm run typecheck
npm run format              # aplica Prettier
```

## Problemas comuns

- **Hook falhou no commit**: leia a saída — branch fora do padrão, lint, tipo, teste ou build.
  Corrija e faça o commit novamente; não use `--no-verify`.
- **`pre-push` falhando em integration/E2E**: confirme que o Docker está rodando
  (`docker compose ps`) e que a porta 3100 está livre.
