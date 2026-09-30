# Condomín.io — Documento 07: Observability

Obrigatória desde o MVP. Três pilares via OpenTelemetry: Logs, Metrics, Traces.

## Logs (estruturados, JSON)

```json
{
  "level": "info",
  "event": "reservation.created",
  "requestId": "req_123",
  "userId": "usr_123",
  "tenantId": "tenant_123",
  "reservationId": "res_123"
}
```

**Nunca logar**: password, tokens/refresh tokens, CPF completo, qualquer dado pessoal
sensível desnecessário. `requestId` obrigatório em toda requisição e propagado para
operações internas (jobs, eventos).

### Implementação atual ([ADR-0005](adr/0005-plataforma-http.md))

- `nestjs-pino` em `apps/api/src/core/logging`: JSON em todos os ambientes, `pino-pretty` apenas
  em `development`. Nível por `LOG_LEVEL`.
- `requestId` vem do header `x-request-id` (se válido) ou é gerado como UUID; é devolvido na
  resposta e incluído em todas as linhas de log da requisição, inclusive as geradas por
  `Logger` do NestJS dentro do fluxo.
- O mesmo `requestId` segue em `RequestContext` (`core/context`, `AsyncLocalStorage`) junto do
  usuário e do tenant, e é gravado na trilha de auditoria: a entrada de auditoria e o log da
  requisição se cruzam pelo id. Job roda com contexto próprio, `job:<nome>:<id>` (ADR-0019).
- Log de acesso por requisição com `req.method`, `req.url` (sem query string e com o token de
  convite mascarado), `res.statusCode` e `responseTime`. Headers e corpo não são logados.
  Probes em `/health/*` não geram log de acesso.
- Redação automática de `password`, `passwordHash`, `token`, `refreshToken` e `cpf` (raiz e um
  nível de profundidade) em logs manuais.
- Traces seguem o mesmo critério do log de acesso: `SanitizingSpanExporter` envolve o exportador
  OTLP e redige `http.target`, `http.url`, `url.path` e `url.full`, além de descartar `url.query`,
  em todo span exportado. `http.route` fica intacto porque é só o template da rota. A sanitização
  vive no exportador porque cada instrumentação grava o path por conta própria (ADR-0010).
- Erros 5xx são logados pelo filtro global com o erro completo e o `requestId`; o cliente
  recebe apenas a mensagem genérica.
- Filas e workers registram uma linha quando perdem a conexão com o Redis e uma quando voltam,
  nunca uma por tentativa de reconexão. Job que falha é logado com o nome do job e o erro
  (ADR-0015).

## Métricas

Técnicas: latência/erros HTTP, latência/erros de DB, latência Redis, tamanho e falhas de fila.
Negócio: `reservations_created`, `reservations_confirmed`, `reservations_rejected`,
`reservations_cancelled`, `reservations_expired`, `invitations_created`, `invitations_accepted`.

## Tracing

### Implementação atual (traces e métricas)

Ver [ADR-0006](adr/0006-telemetria-opentelemetry.md).

- SDK Node do OpenTelemetry iniciado antes do NestJS, em `apps/api/src/core/telemetry`.
- Liga apenas com `OTEL_ENABLED=true` e `OTEL_EXPORTER_OTLP_ENDPOINT` válido; a validação de
  ambiente rejeita a combinação incompleta. Sem isso a API roda sem telemetria.
- Exportação OTLP sobre HTTP para traces e métricas, com intervalo de métricas configurável
  (`OTEL_METRICS_INTERVAL_MS`, padrão 60 s).
- Instrumentação automática de HTTP, Express, NestJS, Postgres e Redis; `fs` desligada e
  `/health/*` fora dos traces.
- Logs emitidos dentro de um span carregam `traceId` e `spanId` junto do `requestId`.
- Local: `docker compose up -d` sobe um Jaeger com UI em http://localhost:16686.
- Spans de Postgres e Redis aparecem dentro da requisição que os originou. O readiness é exceção:
  como `/health/*` é ignorado, suas consultas não viram trace.
- A instrumentação do Redis exige um span pai; a do Postgres não.
- Métricas de negócio desta seção entram junto com os use cases que as emitem.

Span por camada: `Controller → Use Case → Database → Queue → Notification`. Mesmo em
Modular Monolith, isso facilita diagnóstico e uma futura extração de módulo para serviço
próprio.

## Cada Use Case importante deve ter

```
CreateReservation
 ├── trace (span dedicado)
 ├── structured log (reservation.created)
 ├── metric (reservations_created++)
 └── domain event (ReservationCreated)
```

Observabilidade nunca vira lógica de negócio (não decidir fluxo com base em métrica).

## Health checks

`GET /health/live`: processo respondendo.
`GET /health/ready`: Postgres, Redis e filas acessíveis. Contrato em
docs/04.

## Error tracking

Erros inesperados capturados com `requestId`, `tenantId`, `userId`, `route`, `method`,
`version`, `environment`, stack trace — sem dados sensíveis.
