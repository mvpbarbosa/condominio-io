# Condomín.io — Documento 05: API (v1)

Base: `/api/v1`. REST + OpenAPI/Swagger obrigatório em toda rota pública.
Erros sempre com `code` estável (frontend nunca faz match em `message`).
Exceção ao prefixo: os health checks (`/health/live`, `/health/ready`) ficam na raiz, pois são
contrato de infraestrutura (probes), não de produto — ver seção Health.

## Convenção de erro

```json
{
  "code": "RESERVATION_CONFLICT",
  "message": "Selected period is unavailable",
  "requestId": "req_123"
}
```

Códigos centrais: `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`,
`TENANT_MISMATCH`, `RESERVATION_CONFLICT`, `RESERVATION_POLICY_VIOLATION`,
`INVITATION_EXPIRED`, `INVITATION_INVALID`.

## Auth / Identity

| Método | Rota                         | Permissão         |
| ------ | ---------------------------- | ----------------- |
| POST   | `/auth/login`                | público           |
| POST   | `/auth/refresh`              | autenticado       |
| POST   | `/invitations/:token/accept` | público (token)   |
| POST   | `/invitations`               | `identity.invite` |
| GET    | `/me`                        | autenticado       |
| GET    | `/me/memberships`            | autenticado       |

## Condomínio / Estrutura

| Método | Rota                       | Permissão                |
| ------ | -------------------------- | ------------------------ |
| POST   | `/condominiums`            | plataforma               |
| GET    | `/condominiums/:id`        | membership no condomínio |
| POST   | `/condominiums/:id/blocks` | `condominium.manage`     |
| POST   | `/condominiums/:id/units`  | `condominium.manage`     |
| GET    | `/condominiums/:id/units`  | `unit.read` (paginado)   |

## Pessoas

| Método | Rota                       | Permissão                                                       |
| ------ | -------------------------- | --------------------------------------------------------------- |
| POST   | `/residents`               | `resident.create`                                               |
| GET    | `/residents`               | `resident.read` (paginado, filtra por unidade quando não-admin) |
| POST   | `/residents/:id/link-unit` | `resident.update`                                               |
| POST   | `/requests`                | qualquer morador autenticado (auto-serviço)                     |
| POST   | `/requests/:id/approve`    | `request.review`                                                |
| POST   | `/requests/:id/reject`     | `request.review`                                                |

## Veículos

| Método | Rota                      | Permissão                                   |
| ------ | ------------------------- | ------------------------------------------- |
| POST   | `/units/:unitId/vehicles` | `vehicle.create` (dono do vínculo ou admin) |
| GET    | `/units/:unitId/vehicles` | `vehicle.read`                              |

## Espaços

| Método | Rota                              | Permissão               |
| ------ | --------------------------------- | ----------------------- |
| POST   | `/spaces`                         | `space.create`          |
| PATCH  | `/spaces/:id`                     | `space.update`          |
| POST   | `/spaces/:id/schedule`            | `space.update`          |
| POST   | `/spaces/:id/schedule-exceptions` | `space.update`          |
| POST   | `/spaces/:id/block`               | `space.block`           |
| GET    | `/spaces`                         | `space.read` (paginado) |
| GET    | `/spaces/:id/availability?date=`  | `space.read`            |

## Reservas

| Método | Rota                        | Permissão                                             |
| ------ | --------------------------- | ----------------------------------------------------- |
| GET    | `/reservations`             | `reservation.read` (escopo: própria unidade ou admin) |
| POST   | `/reservations`             | `reservation.create`                                  |
| POST   | `/reservations/:id/approve` | `reservation.approve`                                 |
| POST   | `/reservations/:id/reject`  | `reservation.reject`                                  |
| POST   | `/reservations/:id/cancel`  | `reservation.cancel` (solicitante ou admin)           |

`POST /reservations` body:

```json
{
  "spaceId": "uuid",
  "unitId": "uuid",
  "startAt": "2026-09-01T18:00:00Z",
  "endAt": "2026-09-01T22:00:00Z",
  "guests": [{ "name": "...", "phone": "..." }],
  "visitorVehicles": [{ "plate": "ABC1D23" }]
}
```

## Comunicados

| Método | Rota                          | Permissão                |
| ------ | ----------------------------- | ------------------------ |
| POST   | `/communications`             | `communication.create`   |
| POST   | `/communications/:id/publish` | `communication.publish`  |
| GET    | `/communications`             | membership no condomínio |

## Administração / Auditoria / Plataforma

| Método | Rota                     | Permissão     |
| ------ | ------------------------ | ------------- |
| GET    | `/audit-logs`            | `audit.read`  |
| POST   | `/roles`                 | `role.manage` |
| PATCH  | `/roles/:id/permissions` | `role.manage` |
| POST   | `/platform/tenants`      | plataforma    |
| POST   | `/platform/plans`        | plataforma    |

## Paginação (padrão em toda listagem)

`GET /resource?page=1&limit=20&sort=field:asc`
Resposta: `{ "data": [...], "meta": { "page": 1, "limit": 20, "total": 123 } }`

## Health

`GET /health/live`, `GET /health/ready` (verifica Postgres, Redis, filas).
