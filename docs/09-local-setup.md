# Condomín.io — Documento 09: Setup Local

## Pré-requisitos

| Ferramenta        | Versão            | Observação                                                                   |
| ----------------- | ----------------- | ---------------------------------------------------------------------------- |
| Node.js           | 24 LTS (`.nvmrc`) | Versões ímpares (ex. 25) não são LTS; o Vitest 5 emite aviso de engine nelas |
| npm               | 11+               | Vem com o Node                                                               |
| WSL 2             | —                 | Obrigatório para o Docker Desktop no Windows Home (`wsl --install`, admin)   |
| Docker Desktop    | recente           | Postgres e Redis locais; necessário para `pre-push`                          |
| Git               | 2.4x+             | Identidade configurada (`user.name` / `user.email`)                          |
| GitHub CLI (`gh`) | recente           | Opcional — abrir PRs pelo terminal                                           |

## Primeira vez

```bash
git clone <url-do-repositorio> condominio-io
cd condominio-io
npm ci                      # instala dependências, gera o Prisma Client e ativa os git hooks
cp apps/api/.env.example apps/api/.env
docker compose up -d        # Postgres 17 (5432), Redis 7 (6379), Jaeger (16686) e Mailpit (8025)
npm run prisma:migrate:deploy --workspace @condominio/api
npm run prisma:seed --workspace @condominio/api   # permissões, tenant e papel da plataforma
```

Depois, crie o primeiro admin da plataforma (ver [Primeiro acesso](#primeiro-acesso)).

## Banco de dados (Prisma 7)

Configuração em `apps/api/prisma.config.ts` (lê `DATABASE_URL` do `apps/api/.env`).
Convenções em [ADR-0004](adr/0004-convencoes-de-banco-e-prisma-7.md).

```bash
npm run prisma:generate --workspace @condominio/api        # regera o client em src/generated/prisma
npm run prisma:migrate:dev --workspace @condominio/api     # cria/aplica migration em desenvolvimento
npm run prisma:migrate:deploy --workspace @condominio/api  # aplica migrations pendentes
npm run prisma:studio --workspace @condominio/api          # inspeção visual do banco
```

- Constraints que o Prisma não gera (EXCLUDE de reserva, CHECK, extensões) ficam no SQL da
  migration — use a skill `condominio-prisma-migration` ao alterar o schema.
- Testes de integração usam um banco separado (`DATABASE_URL_TEST`, padrão
  `condominio_test`). O global setup só aceita bancos cujo nome termina em `_test`, cria o banco
  se não existir e aplica as migrations com `prisma migrate deploy` (não destrutivo); cada teste
  começa com `TRUNCATE` das tabelas.
- Se uma migration já aplicada for alterada durante o desenvolvimento, recrie o banco de teste
  manualmente: `docker compose exec postgres dropdb -U condominio condominio_test`.

## Variáveis de ambiente

Validadas na inicialização por `apps/api/src/core/config/env.validation.ts`; a API não sobe com
configuração inválida.

| Variável                              | Obrigatória | Padrão                                | Uso                                                          |
| ------------------------------------- | ----------- | ------------------------------------- | ------------------------------------------------------------ |
| `NODE_ENV`                            | não         | `development`                         | `development`, `test` ou `production`                        |
| `PORT`                                | não         | `3000`                                | Porta HTTP                                                   |
| `LOG_LEVEL`                           | não         | `info`                                | `fatal` a `trace`, ou `silent`                               |
| `DATABASE_URL`                        | sim         |                                       | Postgres da aplicação                                        |
| `REDIS_URL`                           | sim         |                                       | Redis                                                        |
| `CORS_ORIGINS`                        | não         | vazio (nenhuma origem)                | Lista separada por vírgula; `*` proibido em produção         |
| `TRUST_PROXY`                         | não         | vazio (nenhum proxy)                  | Proxies confiáveis para `X-Forwarded-For` (ADR-0023)         |
| `RATE_LIMIT_TTL_MS`                   | não         | `60000`                               | Janela do rate limit                                         |
| `RATE_LIMIT_MAX`                      | não         | `100`                                 | Requisições por janela e por IP                              |
| `AUTH_RATE_LIMIT_TTL_MS`              | não         | `60000`                               | Janela do rate limit das rotas de `/auth`                    |
| `AUTH_RATE_LIMIT_MAX`                 | não         | `10`                                  | Requisições por janela e por IP em `/auth`                   |
| `SWAGGER_ENABLED`                     | não         | `true` fora de produção, `false` nela | Publica `/api/docs`                                          |
| `OTEL_ENABLED`                        | não         | `false`                               | Liga o OpenTelemetry; exige endpoint OTLP                    |
| `OTEL_SERVICE_NAME`                   | não         | `condominio-api`                      | Nome do serviço nos traces                                   |
| `OTEL_EXPORTER_OTLP_ENDPOINT`         | não         |                                       | Coletor OTLP HTTP, ex. `http://localhost:4318`               |
| `OTEL_METRICS_INTERVAL_MS`            | não         | `60000`                               | Intervalo de exportação de métricas                          |
| `JWT_ACCESS_SECRET`                   | não         | valor de desenvolvimento              | Segredo do access token; produção recusa o valor padrão      |
| `ACCESS_TOKEN_TTL_SECONDS`            | não         | `900`                                 | Validade do access token                                     |
| `REFRESH_TOKEN_TTL_DAYS`              | não         | `30`                                  | Validade do refresh token                                    |
| `INVITATION_TTL_HOURS`                | não         | `72`                                  | Validade do convite de primeiro acesso                       |
| `RESERVATION_PENDING_TTL_MINUTES`     | não         | `1440`                                | Prazo da reserva pendente antes de expirar                   |
| `JOBS_ENABLED`                        | não         | `true`                                | Liga o worker e o agendamento das filas nesta instância      |
| `RESERVATION_MAINTENANCE_INTERVAL_MS` | não         | `60000`                               | Intervalo do job que expira pendentes e conclui reservas     |
| `CPF_HASH_SECRET`                     | não         | valor de desenvolvimento              | Segredo do HMAC de CPF; produção recusa o valor padrão       |
| `APP_URL`                             | não         | `http://localhost:3001`               | Endereço do frontend nos links dos emails; https em produção |
| `SMTP_HOST`                           | não         | vazio (email desligado)               | Servidor SMTP do provedor de email (ADR-0028)                |
| `SMTP_PORT`                           | não         | `587`                                 | Porta SMTP (465 com `SMTP_SECURE=true`)                      |
| `SMTP_SECURE`                         | não         | `false`                               | TLS direto; com `false`, o STARTTLS segue o servidor         |
| `SMTP_USER` / `SMTP_PASSWORD`         | não         |                                       | Credenciais do SMTP, sempre as duas juntas                   |
| `MAIL_FROM`                           | não         | `Condomín.io <nao-responda@...>`      | Remetente dos emails                                         |
| `PASSWORD_RESET_TTL_MINUTES`          | não         | `60`                                  | Validade do link de recuperação de acesso                    |
| `DATABASE_URL_TEST`                   | não         | `.../condominio_test`                 | Banco dos testes de integração                               |

## Email local

O `docker compose up -d` sobe também o Mailpit, uma caixa de email local, e o `.env.example` da API
já aponta o SMTP para ele (`SMTP_HOST=localhost`, `SMTP_PORT=1025`). Convites e links de nova senha
aparecem em http://localhost:8025, e "Esqueci minha senha" funciona sem configurar provedor. Quem
já tinha um `.env` copia essas duas linhas do `.env.example`.

Sem `SMTP_HOST`, nada é enviado: o convite segue com o link na tela, "Esqueci minha senha" avisa que
a recuperação não está ligada, e em desenvolvimento o texto de cada email aparece no log da API. Em
produção, qualquer provedor com SMTP serve (ADR-0028, ADR-0035).

## Rodando o frontend

O frontend (`apps/web`, Next.js) fala com a API pelo próprio servidor e guarda a sessão em cookies
`httpOnly` (ADR-0023). Com a API rodando na porta 3000:

```bash
npm run dev --workspace @condominio/web     # http://localhost:3001
```

| Variável        | Padrão                                | Uso                                         |
| --------------- | ------------------------------------- | ------------------------------------------- |
| `API_URL`       | `http://localhost:3000`               | Endereço da API visto pelo servidor do Next |
| `COOKIE_SECURE` | `true` em produção, `false` fora dela | Cookie da sessão só em HTTPS                |

Na API, `TRUST_PROXY=loopback` faz o limite por IP valer por usuário quando o frontend roda na mesma
máquina. Em produção, o frontend fica atrás de um proxy que sobrescreve o `X-Forwarded-For`, e
`TRUST_PROXY` lista só a rede do frontend.

## Rodando a API

```bash
npm run start:dev --workspace @condominio/api
```

- Liveness: `GET http://localhost:3000/health/live`
- Readiness (Postgres e Redis): `GET http://localhost:3000/health/ready`
- Swagger: `http://localhost:3000/api/docs`
- Traces (com OTEL_ENABLED=true): `http://localhost:16686`
- Rotas de produto: prefixo `/api/v1` (ver `docs/04-api.md`)

## Primeiro acesso

Instalação nova não tem nenhuma conta, e todo acesso nasce de convite (ADR-0024). Com o seed
aplicado, defina no `apps/api/.env` `PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_NAME` e
`PLATFORM_ADMIN_PASSWORD` (de 10 a 128 caracteres) e crie o admin da plataforma:

```bash
npm run platform:admin --workspace @condominio/api
```

Só esse comando lê as três variáveis; a API não usa. Rodar de novo não duplica nada e nunca troca a
senha de uma conta que já existe. Depois de criar, tire a senha do `.env`.

Com a API e o frontend no ar, entre em `http://localhost:3001` com esse email e senha:

1. Em **Planos**, crie um plano.
2. Em **Clientes**, crie o cliente, abra a assinatura e cadastre o condomínio.
3. No condomínio, **Convidar administrador** pede nome, email e CPF e mostra o link de primeiro
   acesso, que também vai por email (no ambiente local, para o Mailpit em http://localhost:8025). A
   pessoa define a senha e entra administrando o condomínio (ADR-0030).
4. A administração monta a **Estrutura** (blocos e unidades geradas por andar), os **Espaços** e os
   **Moradores** (com email, o convite de acesso sai junto), e convida o síndico em **Convites**.

O passo a passo de cada tela, com capturas, está no [manual do usuário](manual/README.md).

## Testes

```bash
npm run test:unit           # Vitest — rápido, sem dependências externas
npm run test:integration    # Vitest — requer docker compose up
npm run test:e2e            # build + Playwright sobe a API na porta 3100
```

Os testes E2E da API usam o fixture `request` do Playwright e não precisam de navegador. Os do
frontend dirigem um Chromium de verdade contra a API buildada (portas 3110 e 3120); na primeira vez,
rode `npx playwright install chromium`.

As capturas e os GIFs do [manual do usuário](manual/README.md) saem de um roteiro Playwright na
mesma pilha do E2E (`apps/web/test/manual`), que monta um condomínio do zero:

```bash
npm run build --workspace @condominio/api
npm run build --workspace @condominio/web
npm run manual --workspace @condominio/web    # grava em docs/manual/img e docs/manual/gif
```

Os GIFs são capturas da tela em intervalos durante cada passo, montadas em JavaScript (`gifenc`),
sem ferramenta externa. O roteiro não roda nos hooks nem no CI: rode quando uma tela do manual mudar.

O E2E tem banco e Redis próprios, para nunca disputar dados nem fila com a API de desenvolvimento
aberta: `E2E_DATABASE_URL` (padrão `condominio_e2e`, criado na primeira execução e aceito só com nome
terminado em `_e2e`) e `E2E_REDIS_URL` (padrão `redis://localhost:6379/1`). O seed do E2E apaga e
recria os próprios tenants a cada execução.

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
- **`docker` retorna `500 Internal Server Error` em `dockerDesktopLinuxEngine`**: a engine Linux
  não subiu — no Windows Home isso normalmente significa WSL 2 ausente. Rode `wsl --install`
  como administrador, reinicie e abra o Docker Desktop novamente.
- **`Cannot find module '.../generated/prisma/client'`**: rode `npm run prisma:generate
--workspace @condominio/api`.
