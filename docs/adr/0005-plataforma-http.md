# ADR-0005: Plataforma HTTP da API

- Status: Aceito
- Data: 2026-09-15

## Contexto

A Fase 1 (docs/07) exige, antes dos módulos de domínio: configuração por ambiente, logs
estruturados com `requestId`, contrato de erro com `code` estável (docs/04), validação de entrada,
OpenAPI, proteções HTTP (headers, CORS, rate limiting) e health checks de liveness e readiness
(docs/06). Os agents `security-reviewer` e `devops-observability` também exigem nunca logar dados
sensíveis e nunca usar CORS `*` em produção.

## Decisão

1. **Configuração**: `@nestjs/config` com validação por `class-validator` na inicialização
   (`EnvironmentVariables`). A API não sobe com configuração inválida, e a mensagem de erro não
   repete os valores recebidos. Serviços recebem `ConfigService<EnvironmentVariables, true>`.
2. **Logs**: `nestjs-pino` em JSON (pretty apenas em `development`).
   - `x-request-id` recebido é reaproveitado se tiver até 64 caracteres `[A-Za-z0-9._-]`; caso
     contrário é gerado um UUID. O id volta no header da resposta e aparece como `requestId` em
     todas as linhas de log da requisição.
   - Requisições são serializadas só com `method`, `url` e `statusCode`: sem headers, sem corpo e
     sem query string; o token de `/invitations/:token` é mascarado.
   - Campos como `password`, `token`, `refreshToken` e `cpf` são redigidos em logs manuais.
   - Probes em `/health/*` não geram log de acesso.
3. **Erros**: filtro global converte toda exceção em `{ code, message, requestId, details? }`.
   - Status sem `code` explícito são mapeados (400 `VALIDATION_ERROR`, 401 `UNAUTHORIZED`,
     403 `FORBIDDEN`, 404 `NOT_FOUND`, 409 `CONFLICT`, 413 `PAYLOAD_TOO_LARGE`,
     429 `TOO_MANY_REQUESTS`, 503 `SERVICE_UNAVAILABLE`, demais 4xx `REQUEST_ERROR`, 5xx
     `INTERNAL_ERROR`).
   - Uma `HttpException` com `{ code, message }` preserva o `code` de negócio (base para o
     mapeamento de domain errors).
   - Respostas 5xx nunca expõem a mensagem original; o erro completo vai só para o log.
   - O 404 de rota inexistente responde `Route not found`, porque a mensagem padrão do roteador
     ecoa a URL completa, que pode conter tokens.
4. **Validação**: `ValidationPipe` global com `whitelist`, `forbidNonWhitelisted` e `transform`;
   violações viram `details: [{ field, messages }]`, com caminho para campos aninhados.
5. **Segurança HTTP**: `helmet` em todas as respostas (CSP desligada fora de produção, porque o
   Swagger UI usa scripts inline), CORS restrito a `CORS_ORIGINS` e rejeição de `*` em produção,
   rate limiting global por IP com `@nestjs/throttler` (padrão 100 requisições por 60 s).
6. **OpenAPI**: Swagger em `/api/docs` e `/api/docs-json`, habilitado por padrão fora de produção e
   desabilitado por padrão em produção (`SWAGGER_ENABLED`).
7. **Readiness**: `/health/ready` com `@nestjs/terminus` verifica Postgres (`SELECT 1`) e Redis
   (`PING`), cada um com timeout de 3 s. Em falha responde 503 no envelope padrão, sem detalhes da
   dependência (que ficam no log). Redis e Prisma conectam sob demanda, então a API sobe mesmo com
   dependências fora do ar e o liveness continua respondendo.

## Alternativas consideradas

- **Zod para validar o ambiente**: mais uma biblioteca de validação além do `class-validator` já
  exigido para DTOs.
- **Winston**: mais lento e sem integração pronta de contexto por requisição como o `nestjs-pino`.
- **Devolver o corpo do Terminus no 503**: expõe hosts, portas e mensagens de erro internas a
  qualquer cliente.
- **Rate limiting com storage no Redis já agora**: só é necessário com múltiplas instâncias, e o
  provedor de nuvem ainda não foi definido (pendência de docs/07).

## Consequências

- Adiados para quando houver consumidor: helper de paginação (primeiro endpoint de listagem),
  contexto por requisição com CLS (junto com o `TenantContext` no módulo identity), verificação de
  filas no readiness (junto com BullMQ) e OpenTelemetry (PR dedicado).
- Com mais de uma instância da API, o throttler precisa de storage compartilhado (Redis) e a
  aplicação precisa de `trust proxy` configurado atrás do load balancer.
- Toda variável nova de ambiente entra em `EnvironmentVariables`, em `.env.example` e em
  docs/09.
