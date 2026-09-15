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

## Métricas

Técnicas: latência/erros HTTP, latência/erros de DB, latência Redis, tamanho e falhas de fila.
Negócio: `reservations_created`, `reservations_confirmed`, `reservations_rejected`,
`reservations_cancelled`, `reservations_expired`, `invitations_created`, `invitations_accepted`.

## Tracing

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

`GET /health/live` — processo respondendo.
`GET /health/ready` — Postgres, Redis e fila acessíveis.

## Error tracking

Erros inesperados capturados com `requestId`, `tenantId`, `userId`, `route`, `method`,
`version`, `environment`, stack trace — sem dados sensíveis.
