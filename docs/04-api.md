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

Erros de validação incluem `details` por campo (campos aninhados usam caminho com ponto):

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Request validation failed",
  "requestId": "req_123",
  "details": [{ "field": "guests.0.name", "messages": ["name must be a string"] }]
}
```

Códigos de negócio: `TENANT_MISMATCH`, `RESERVATION_CONFLICT`, `RESERVATION_POLICY_VIOLATION`,
`INVITATION_EXPIRED`, `INVITATION_INVALID`, `EMAIL_ALREADY_REGISTERED`,
`CONDOMINIUM_DOCUMENT_TAKEN`, `CONDOMINIUM_NOT_FOUND`, `TENANT_NOT_ACTIVE`, `BLOCK_NAME_TAKEN`,
`BLOCK_NOT_FOUND`, `UNIT_IDENTIFIER_TAKEN`, `UNIT_NOT_FOUND`, `RESIDENT_NOT_FOUND`,
`PERSON_UNIT_CONFLICT`, `PERSON_UNIT_DUPLICATED`, `PERSON_UNIT_NOT_FOUND`,
`PERSON_UNIT_ALREADY_ENDED`, `REQUEST_NOT_FOUND`, `REQUEST_ALREADY_REVIEWED`, `SPACE_NOT_FOUND`,
`SPACE_NAME_TAKEN`, `SPACE_INACTIVE`, `SPACE_BLOCK_CONFLICT`, `RESERVATION_NOT_FOUND`,
`RESERVATION_INVALID_TRANSITION`, `RESERVATION_EXPIRED`, `RESERVATION_UNIT_NOT_ALLOWED`,
`RESERVATION_NOT_OWNED`, `COMMUNICATION_NOT_FOUND`, `COMMUNICATION_ALREADY_PUBLISHED`,
`AUDIENCE_TARGET_NOT_FOUND`, `NOTIFICATION_NOT_FOUND`, `MEMBER_NOT_FOUND`, `ROLE_NOT_FOUND`,
`ROLE_ASSIGNMENT_FORBIDDEN`, `ADMINISTRATIVE_CAPACITY_REQUIRED`, `TENANT_ACCESS_BLOCKED`,
`TENANT_NOT_FOUND`, `TENANT_CANCELLED`, `TENANT_INVALID_TRANSITION`, `PLATFORM_TENANT_IMMUTABLE`,
`PLAN_NAME_TAKEN`, `PLAN_NOT_FOUND`, `SUBSCRIPTION_NOT_FOUND`, `SUBSCRIPTION_ALREADY_OPEN`,
`SUBSCRIPTION_INVALID_TRANSITION`, `PARKING_SPACE_IDENTIFIER_TAKEN`, `PARKING_SPACE_NOT_FOUND`,
`VEHICLE_ALREADY_REGISTERED`, `VEHICLE_NOT_FOUND`, `VEHICLE_UNIT_NOT_ALLOWED`.

Códigos de plataforma, usados quando a exceção não informa um `code` próprio:

| Status     | `code`                |
| ---------- | --------------------- |
| 400        | `VALIDATION_ERROR`    |
| 401        | `UNAUTHORIZED`        |
| 403        | `FORBIDDEN`           |
| 404        | `NOT_FOUND`           |
| 409        | `CONFLICT`            |
| 413        | `PAYLOAD_TOO_LARGE`   |
| 429        | `TOO_MANY_REQUESTS`   |
| 503        | `SERVICE_UNAVAILABLE` |
| outros 4xx | `REQUEST_ERROR`       |
| outros 5xx | `INTERNAL_ERROR`      |

Respostas 5xx nunca trazem a mensagem original do erro. Rota inexistente responde 404
`NOT_FOUND` com `message: "Route not found"`, sem ecoar a URL requisitada. Implementação e motivos
em [ADR-0005](adr/0005-plataforma-http.md).

## Cabeçalhos e limites

- `x-request-id`: enviado pelo cliente é reaproveitado se tiver até 64 caracteres
  `[A-Za-z0-9._-]`; caso contrário a API gera um UUID. Sempre volta na resposta e no campo
  `requestId` dos erros.
- Rate limiting global por IP: `RATE_LIMIT_MAX` requisições a cada `RATE_LIMIT_TTL_MS`
  (padrão 100 por 60 s). Excedido, responde 429 `TOO_MANY_REQUESTS`. Health checks não contam.
- CORS restrito às origens de `CORS_ORIGINS`.
- `X-Condominium-Id`: obrigatório em toda rota escopada a condomínio. A API confirma membership
  ativa do usuário naquele condomínio e que ele pertence ao tenant do token. Sem o header responde
  400 `CONDOMINIUM_CONTEXT_MISSING`; sem membership ativa, 403 `MEMBERSHIP_REQUIRED`; condomínio de
  outro tenant, 403 `TENANT_MISMATCH`; permissão ausente, 403 `FORBIDDEN` (ADR-0009).

## OpenAPI

Swagger UI em `/api/docs` e documento JSON em `/api/docs-json`. Habilitado por padrão fora de
produção e desabilitado por padrão em produção (`SWAGGER_ENABLED`).

## Auth / Identity

| Método | Rota                           | Permissão               |
| ------ | ------------------------------ | ----------------------- |
| POST   | `/auth/login`                  | público                 |
| POST   | `/auth/refresh`                | público (refresh token) |
| POST   | `/auth/logout`                 | público (refresh token) |
| GET    | `/auth/password-reset`         | público                 |
| POST   | `/auth/password-reset`         | público                 |
| POST   | `/auth/password-reset/confirm` | público (token)         |
| POST   | `/invitations/:token/accept`   | público (token)         |
| POST   | `/invitations`                 | `identity.invite`       |
| GET    | `/invitations`                 | `identity.invite`       |
| GET    | `/me`                          | autenticado             |
| GET    | `/me/memberships`              | autenticado             |
| POST   | `/me/password`                 | autenticado             |

### Sessão

Detalhes e motivos em [ADR-0008](adr/0008-autenticacao-e-sessao.md).

`POST /auth/login` recebe `{ email, password }` e responde:

```json
{
  "accessToken": "jwt",
  "accessTokenExpiresInSeconds": 900,
  "refreshToken": "token-opaco",
  "refreshTokenExpiresAt": "2026-10-25T12:00:00.000Z"
}
```

- O access token vai no header `Authorization: Bearer <token>`; as claims trazem só o usuário e o tenant, e as permissões são conferidas no servidor a cada requisição.
- `POST /auth/refresh` recebe `{ refreshToken }`, rotaciona a sessão e devolve o mesmo formato. O token anterior deixa de valer.
- `GET /me` traz a pessoa, os condomínios com vínculo ativo em tenant ativo (`condominiumName`,
  `timezone`, `roles` e `permissions` de cada um) e `platformPermissions`. As permissões servem para
  a tela montar a navegação; a API continua conferindo cada requisição (ADR-0023).
- Reapresentar um refresh token já rotacionado responde 401 `SESSION_REUSE_DETECTED` e revoga todas as sessões daquele login. Token revogado ou expirado responde 401 `SESSION_INVALID`.
- `POST /auth/logout` recebe `{ refreshToken }`, responde 204 e revoga a sessão. É idempotente.
- Email inexistente, senha errada e conta inapta respondem o mesmo 401 `INVALID_CREDENTIALS`.
- Senha certa em tenant suspenso ou cancelado responde 403 `TENANT_ACCESS_BLOCKED`, e o refresh
  também; a família de sessões continua viva para quando a plataforma reativar o tenant (ADR-0021).
- Rotas de `/auth` têm limite de 10 requisições por minuto por IP.
- `POST /me/password` recebe `{ currentPassword, newPassword }` e responde 204. A senha nova segue
  as regras do primeiro acesso (10 a 128 caracteres); fora disso, 400 `VALIDATION_ERROR`. Senha atual
  errada responde 403 `CURRENT_PASSWORD_INVALID`, e não 401, porque quem chama já está autenticado.
- `POST /auth/password-reset` recebe `{ email }` e responde 202 sempre, exista a conta ou não; só
  conta ativa de tenant ativo recebe o link por email, no máximo três por hora (ADR-0028).
- `GET /auth/password-reset` responde `{ available }`: falso quando o ambiente não envia email, e a
  tela de "Esqueci minha senha" avisa em vez de prometer o link (ADR-0035).
- `POST /auth/password-reset/confirm` recebe `{ token, password }`, troca a senha, revoga todas as
  sessões do usuário e responde com uma sessão nova, no formato do login. Link desconhecido, vencido
  ou já usado responde 400 `PASSWORD_RESET_INVALID`; senha fora das regras, 400 `VALIDATION_ERROR`.
- `POST /invitations` responde também `emailSent`: com SMTP configurado, o link vai por email ao
  convidado, além de voltar na resposta.
  A troca revoga todas as sessões do usuário, inclusive a de quem trocou, que entra de novo com a
  senha nova. Tem o mesmo limite de requisições do login e entra na trilha de auditoria do tenant
  do usuário (ADR-0025).

### Convite e primeiro acesso

Detalhes e motivos em [ADR-0010](adr/0010-convites-eventos-e-transacoes.md).

`POST /invitations` exige `identity.invite` e o header `X-Condominium-Id`. Recebe
`{ fullName, email, cpf, phone?, channel?, context? }` e responde 201 com o convite mais o
`token` em texto:

```json
{
  "id": "uuid",
  "personId": "uuid",
  "channel": "email",
  "destination": "maria@exemplo.com",
  "status": "PENDING",
  "context": "onboarding",
  "expiresAt": "2026-10-02T12:00:00.000Z",
  "createdAt": "2026-09-29T12:00:00.000Z",
  "token": "token-opaco"
}
```

- O `token` volta uma única vez, para quem convidou repassar o link; o banco guarda só o hash. O
  envio automático por email ou WhatsApp depende do módulo de notificação (pendência aberta).
- `channel` aceita `email` (padrão) ou `phone`; no canal `phone` o telefone é obrigatório.
- `cpf` é obrigatório e validado pelo dígito verificador (ADR-0031). Pessoa e acesso são
  reaproveitados quando já existem no tenant (mesmo CPF, ou reconvite de um acesso ainda
  `INVITED`). Email de usuário ativo responde 409 `EMAIL_ALREADY_REGISTERED`; CPF de quem já tem
  acesso com outro email, 409 `PERSON_ALREADY_HAS_ACCESS`; reconvite com CPF diferente do da
  pessoa, 409 `INVITATION_CPF_MISMATCH`.
- `roleId` é opcional: é o papel do condomínio que o aceite concede. Convidar com papel exige
  `role.manage` (403 `ROLE_ASSIGNMENT_FORBIDDEN`), e papel de outro condomínio responde 400
  `ROLE_NOT_FOUND`. Sem `roleId`, o convidado entra como `morador` (ADR-0020).
- `GET /invitations` lista os convites pendentes do condomínio, sem o token.
- `POST /invitations/:token/accept` é público, recebe `{ password }` (10 a 128 caracteres), define a
  senha, ativa o usuário, cria o vínculo com o papel do convite (sem papel, `morador`) e responde 200 com o mesmo par de
  tokens do login. Token desconhecido ou já usado responde 400 `INVITATION_INVALID`; convite vencido
  responde 400 `INVITATION_EXPIRED` e passa a `EXPIRED`. A rota tem o mesmo limite de requisições de
  `/auth`.

## Condomínio / Estrutura

| Método | Rota                              | Permissão                         |
| ------ | --------------------------------- | --------------------------------- |
| POST   | `/condominiums`                   | `platform.tenant.manage`          |
| GET    | `/condominiums/:id`               | membership no condomínio          |
| POST   | `/condominiums/:id/blocks`        | `condominium.manage`              |
| GET    | `/condominiums/:id/blocks`        | `unit.read`                       |
| POST   | `/condominiums/:id/units`         | `condominium.manage`              |
| POST   | `/condominiums/:id/units/bulk`    | `condominium.manage`              |
| PATCH  | `/condominiums/:id/units/:unitId` | `condominium.manage`              |
| POST   | `/condominiums/:id/units/delete`  | `condominium.manage`              |
| DELETE | `/condominiums/:id/units/:unitId` | `condominium.manage`              |
| GET    | `/condominiums/:id/units`         | `unit.read` (paginado, `blockId`) |

Detalhes e motivos em [ADR-0011](adr/0011-modulo-condominio-e-paginacao.md).

- `POST /condominiums` é rota de plataforma: a permissão vem de papel global do usuário
  (`user_roles`), não de membership, então quem administra um condomínio não cria outro. O corpo
  traz `tenantId`, `name`, `legalName`, `document` (CNPJ com ou sem máscara) e `address`
  (`street`, `number`, `complement?`, `district`, `city`, `state`, `zipCode`). A criação já
  provisiona os papéis `sindico`, `administrador` e `morador`.
- Documento repetido no tenant responde 409 `CONDOMINIUM_DOCUMENT_TAKEN`; tenant suspenso ou
  inexistente responde 409 `TENANT_NOT_ACTIVE`; CNPJ, UF ou CEP inválidos respondem 400
  `VALIDATION_ERROR`.
- Nas rotas aninhadas o condomínio do contexto é o do path, e o header `X-Condominium-Id` é
  dispensável. Se o header vier divergente do path, a resposta é 400
  `CONDOMINIUM_CONTEXT_MISMATCH`.
- Bloco com nome repetido responde 409 `BLOCK_NAME_TAKEN`; unidade com identificador repetido no
  mesmo bloco responde 409 `UNIT_IDENTIFIER_TAKEN`; bloco de outro condomínio responde 404
  `BLOCK_NOT_FOUND`. O identificador é normalizado em maiúsculas.
- Com bloco no condomínio, unidade sem `blockId` responde 422 `UNIT_BLOCK_REQUIRED`. Criar o
  primeiro bloco passa para ele as unidades que estavam sem bloco e responde `adoptedUnits` com a
  quantidade (ADR-0029).
- `POST /units/bulk` recebe `identifiers` (até 1000, repetidas contam uma vez), `blockIds` e
  `type?`, e cria a mesma lista em cada bloco numa transação; responde 201 com `created` e
  `skipped` (as que já existiam no bloco). Bloco de outro condomínio derruba o lote inteiro com
  404 `BLOCK_NOT_FOUND`.
- `PATCH /units/:unitId` com `{ blockId }` muda a unidade de bloco sem mudar o id; identificação
  já usada no destino responde 409 `UNIT_IDENTIFIER_TAKEN`, e unidade de outro condomínio, 404
  `UNIT_NOT_FOUND`.
- `POST /units/delete` recebe `{ unitIds }` (até 1000) e apaga as unidades sem histórico; responde
  200 com `deleted` (ids apagados) e `kept`, as que ficaram com os motivos: `RESIDENTS` (vínculo de
  morador, aberto ou encerrado), `RESERVATIONS`, `VEHICLES`, `PARKING_SPACES` (vaga ligada agora) e
  `COMMUNICATIONS` (público de comunicado). Unidade de outro condomínio derruba o pedido com 404
  `UNIT_NOT_FOUND`. `DELETE /units/:unitId` faz o mesmo para uma, com 204, e a que tem histórico
  responde 409 `UNIT_IN_USE` (ADR-0034).

## Pessoas

| Método | Rota                         | Permissão                                                       |
| ------ | ---------------------------- | --------------------------------------------------------------- |
| POST   | `/residents`                 | `resident.create`                                               |
| POST   | `/residents/lookup`          | `resident.create`                                               |
| GET    | `/residents`                 | `resident.read` (paginado, filtra por unidade quando não-admin) |
| POST   | `/residents/:id/link-unit`   | `resident.update`                                               |
| POST   | `/residents/:id/unlink-unit` | `resident.update`                                               |
| POST   | `/requests`                  | qualquer morador autenticado (auto-serviço)                     |
| GET    | `/requests`                  | membership (morador vê os próprios; revisor vê todos)           |
| POST   | `/requests/:id/approve`      | `request.review`                                                |
| POST   | `/requests/:id/reject`       | `request.review`                                                |

Detalhes e motivos em [ADR-0012](adr/0012-pessoas-vinculos-e-pedidos.md). Todas as rotas usam o
header `X-Condominium-Id`.

- `POST /residents` recebe `{ fullName, unitId, relationType, phone?, cpf?, startDate? }` e
  responde 201 com o vínculo. `relationType` é `OWNER`, `RESIDENT`, `TENANT` ou `DEPENDENT`. Com
  CPF já cadastrado no tenant, a pessoa existente é reaproveitada.
- `POST /residents/lookup` recebe `{ cpf }` e responde 200 com `{ personId, fullName, phone?,
units: [{ unitId, identifier, blockId?, relationType }] }` de quem tem vínculo aberto neste
  condomínio; sem isso, 404 `RESIDENT_NOT_FOUND`, mesmo que a pessoa exista em outro condomínio do
  tenant. O CPF vai no corpo para não ficar em log de URL (ADR-0031).
- Datas de vínculo são `YYYY-MM-DD`; sem data, vale o hoje do fuso do condomínio (ADR-0013).
- Morar em duas unidades ao mesmo tempo responde 409 `PERSON_UNIT_CONFLICT` (RN-008); repetir o
  mesmo vínculo ativo responde 409 `PERSON_UNIT_DUPLICATED`. Proprietário pode ter várias unidades.
- `POST /residents/:id/unlink-unit` recebe `{ unitId, endDate? }` e encerra o vínculo aberto, que
  continua no histórico. Sem vínculo aberto, 404 `PERSON_UNIT_NOT_FOUND`.
- `GET /residents` aceita `unitId`, `includeEnded` e `sort` (`fullName`, `startDate`). Quem não tem
  `resident.create` vê só as unidades onde tem vínculo aberto, qualquer que seja o filtro.
- `POST /requests` recebe `{ type: "RESIDENT_UPDATE", payload: { fullName?, phone? } }`. O payload
  é validado na abertura; pedido sem campo para alterar responde 400 `VALIDATION_ERROR`.
- Aprovar aplica a mudança na pessoa de quem pediu e responde 200 com o pedido; revisar de novo
  responde 409 `REQUEST_ALREADY_REVIEWED`. `GET /requests` aceita `status` e `sort` (`createdAt`,
  mais novo primeiro por padrão), e cada pedido da lista traz `requesterName`, o nome atual de quem
  pediu, para quem revisa saber de quem são os dados que vão mudar.

## Garagem

Detalhes e motivos em [ADR-0022](adr/0022-garagem-vagas-e-veiculos.md).

| Método | Rota                                              | Permissão                                              |
| ------ | ------------------------------------------------- | ------------------------------------------------------ |
| POST   | `/condominiums/:condominiumId/parking-spaces`     | `condominium.manage`                                   |
| GET    | `/condominiums/:condominiumId/parking-spaces`     | `unit.read` (paginado, `unitId`)                       |
| PATCH  | `/condominiums/:condominiumId/parking-spaces/:id` | `condominium.manage`                                   |
| POST   | `/units/:unitId/vehicles`                         | `vehicle.create` (vínculo aberto ou `resident.update`) |
| GET    | `/units/:unitId/vehicles`                         | `vehicle.read` (vínculo aberto ou `resident.update`)   |
| DELETE | `/units/:unitId/vehicles/:vehicleId`              | `vehicle.create` (vínculo aberto ou `resident.update`) |

- A vaga recebe `{ identifier, unitId? }`; o identificador é normalizado em maiúsculas, e repetido
  no condomínio responde 409 `PARKING_SPACE_IDENTIFIER_TAKEN`. `PATCH` recebe `{ unitId }`, e
  `null` devolve a vaga ao condomínio. Unidade de outro condomínio responde 404 `UNIT_NOT_FOUND`.
- As rotas de veículo usam o header `X-Condominium-Id`. O veículo recebe `{ plate, model?, color? }`,
  com placa antiga ou Mercosul normalizada (`ABC1D23`). Placa repetida na unidade responde 409
  `VEHICLE_ALREADY_REGISTERED`.
- Morador cadastra, lista e remove só nas unidades com vínculo aberto; fora delas, 403
  `VEHICLE_UNIT_NOT_ALLOWED`. Quem tem `resident.update` gere os veículos de qualquer unidade.
- Criar e trocar a unidade da vaga, cadastrar e remover veículo entram na trilha de auditoria.

## Espaços

| Método | Rota                              | Permissão               |
| ------ | --------------------------------- | ----------------------- |
| POST   | `/spaces`                         | `space.create`          |
| PATCH  | `/spaces/:id`                     | `space.update`          |
| POST   | `/spaces/:id/schedule`            | `space.update`          |
| POST   | `/spaces/:id/schedule-exceptions` | `space.update`          |
| POST   | `/spaces/:id/block`               | `space.block`           |
| GET    | `/spaces`                         | `space.read` (paginado) |
| GET    | `/spaces/:id`                     | `space.read`            |
| GET    | `/spaces/:id/availability?date=`  | `space.read`            |

Detalhes e motivos em [ADR-0013](adr/0013-espacos-fuso-e-disponibilidade.md). Todas as rotas usam o
header `X-Condominium-Id`.

- `POST /spaces` recebe `name`, `type` (texto livre), as regras (`capacity`, `guestLimit`,
  `approvalRequired`, `reservationMode?`, `reservationDuration?`, `minimumAdvance`,
  `maximumAdvance`, todos em minutos
  quando são tempo, `cancellationPolicy: { allowCancellation, minimumCancellationAdvance }`,
  `reservationLimit?`, `fee?` como texto decimal) e `schedule?`. Regra incoerente, como limite de
  convidados acima da capacidade, responde 400 `VALIDATION_ERROR`; nome repetido no condomínio, sem
  diferenciar maiúsculas, responde 409 `SPACE_NAME_TAKEN`.
- `reservationMode` é `FIXED` (padrão: blocos de `reservationDuration`, obrigatória) ou
  `FULL_PERIOD` ("dia inteiro": cada faixa de funcionamento do dia é uma reserva só, sem
  `reservationDuration`). Passar a `FULL_PERIOD` descarta a duração; voltar a `FIXED` exige
  informá-la (ADR-0033).
- `PATCH /spaces/:id` aceita qualquer subconjunto dos campos acima e `status` (`ACTIVE`,
  `INACTIVE`). Espaço inativo não oferece horário. Campo ausente fica como está; `null` em
  `reservationLimit` ou `fee` tira a regra, como no espaço criado sem ela.
- `POST /spaces/:id/schedule` recebe `{ entries: [{ weekday, startTime, endTime }] }` e substitui a
  grade inteira. `weekday` vai de 0 (domingo) a 6; horários são `HH:MM` locais, até `24:00`. Fim
  antes do início termina no dia seguinte (`12:00` às `02:00`), e a faixa pertence ao dia em que
  começa; fim igual ao início é recusado. Faixas não se sobrepõem, nem a que passa da meia-noite
  com a do dia seguinte.
- `POST /spaces/:id/schedule-exceptions` recebe `{ date, isClosed, startTime?, endTime? }`; nova
  exceção para a mesma data substitui a anterior.
- `POST /spaces/:id/block` recebe `{ startAt, endAt, reason }` em ISO 8601. Bloqueio que cobre
  reserva `PENDING` ou `CONFIRMED` responde 409 `SPACE_BLOCK_CONFLICT`.
- `GET /spaces/:id/availability?date=YYYY-MM-DD` responde, no fuso do condomínio:

```json
{
  "date": "2026-10-10",
  "timeZone": "America/Sao_Paulo",
  "reservationMode": "FIXED",
  "reservationDurationMinutes": 120,
  "openWindows": [{ "startAt": "2026-10-10T13:00:00.000Z", "endAt": "2026-10-10T21:00:00.000Z" }],
  "freeWindows": [{ "startAt": "2026-10-10T17:00:00.000Z", "endAt": "2026-10-10T21:00:00.000Z" }],
  "slots": [{ "startAt": "2026-10-10T17:00:00.000Z", "endAt": "2026-10-10T19:00:00.000Z" }]
}
```

`openWindows` é o horário do dia sem bloqueios, `freeWindows` desconta as reservas ativas e
`slots` são os horários do tamanho da reserva dentro da antecedência permitida. É leitura de apoio:
quem garante que não há conflito é a reserva.

## Reservas

| Método | Rota                        | Permissão                                             |
| ------ | --------------------------- | ----------------------------------------------------- |
| GET    | `/reservations`             | `reservation.read` (escopo: própria unidade ou admin) |
| GET    | `/reservations/:id`         | `reservation.read` (mesmo escopo)                     |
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

Detalhes e motivos em [ADR-0014](adr/0014-reservas-policies-e-concorrencia.md). Todas as rotas usam
o header `X-Condominium-Id`; "admin" aqui é quem tem `reservation.approve`.

- O período precisa ser um dos horários de `GET /spaces/:id/availability` (`slots`). Espaço sem
  aprovação confirma na hora; com aprovação, a reserva nasce `PENDING` com `expiresAt`.
- Morador reserva para unidade onde tem vínculo aberto; fora disso, 403
  `RESERVATION_UNIT_NOT_ALLOWED`. Admin reserva para qualquer unidade do condomínio.
- Regra do espaço violada responde 422 `RESERVATION_POLICY_VIOLATION`, com o campo em `details`:
  `guests` (capacidade), `startAt` (antecedência ou horário fora da grade), `endAt` (duração) e
  `unitId` (limite do mês ou inadimplência).
- Horário ocupado por reserva ativa responde 409 `RESERVATION_CONFLICT`, venha da checagem da
  aplicação ou da constraint do banco em caso de corrida.
- Aprovar ou rejeitar só vale para `PENDING`; fora disso, 409 `RESERVATION_INVALID_TRANSITION`.
  Aprovar depois do prazo responde 409 `RESERVATION_EXPIRED`.
- Cancelar vale para `PENDING` e `CONFIRMED` que ainda não terminaram. Morador cancela só a própria
  reserva (403 `RESERVATION_NOT_OWNED`) e dentro da política do espaço; admin cancela sempre.
- `GET /reservations` aceita `spaceId`, `unitId`, `status`, `from`, `to` e `sort` (`startAt`,
  `createdAt`). Reserva fora do escopo do usuário responde 404 `RESERVATION_NOT_FOUND`.

## Comunicados

| Método | Rota                                  | Permissão                |
| ------ | ------------------------------------- | ------------------------ |
| POST   | `/communications`                     | `communication.create`   |
| PATCH  | `/communications/:id`                 | `communication.create`   |
| POST   | `/communications/:id/publish`         | `communication.publish`  |
| GET    | `/communications`                     | membership no condomínio |
| GET    | `/communications/:id`                 | membership no condomínio |
| POST   | `/communications/:id/images`          | `communication.create`   |
| GET    | `/communications/:id/images`          | membership no condomínio |
| DELETE | `/communications/:id/images/:imageId` | `communication.create`   |

Detalhes e motivos em [ADR-0016](adr/0016-comunicados-e-publico-alvo.md). Todas as rotas usam o
header `X-Condominium-Id`.

- `POST /communications` recebe `{ title, body, audiences: [{ scope, targetId? }] }` e cria
  rascunho. `scope` é `CONDOMINIUM`, `BLOCK`, `UNIT` ou `USERS`; os três últimos exigem `targetId`.
  Alvo que não é do condomínio responde 400 `AUDIENCE_TARGET_NOT_FOUND`.
- `PATCH /communications/:id` edita o rascunho. Editar ou publicar de novo um comunicado publicado
  responde 409 `COMMUNICATION_ALREADY_PUBLISHED`.
- A resposta traz `status` `DRAFT` ou `PUBLISHED`. Quem tem `communication.create` lista todos,
  inclusive rascunhos; os demais listam só o publicado que os alcança, e fora disso o comunicado
  responde 404 `COMMUNICATION_NOT_FOUND`.
- `POST /communications/:id/images` recebe o arquivo no corpo, em binário, com `Content-Type`
  `image/jpeg`, `image/png` ou `image/webp`, até 1 MB, e responde 201 com `{ id, contentType,
sizeBytes, createdAt }`. Tipo fora da lista, conteúdo que não é do tipo informado (SVG ou HTML
  com nome de imagem) ou tamanho acima do limite respondem 400 `COMMUNICATION_IMAGE_INVALID`; a
  sexta imagem, 409 `COMMUNICATION_IMAGE_LIMIT`. Só o rascunho recebe ou perde imagem: publicado
  responde 409 `COMMUNICATION_ALREADY_PUBLISHED` (ADR-0032).
- `GET /communications/:id/images` devolve as imagens na ordem em que entraram, cada uma com
  `dataUrl` (`data:<tipo>;base64,...`), para quem vê o comunicado. `DELETE` responde 204; imagem de
  outro comunicado, 404 `COMMUNICATION_IMAGE_NOT_FOUND`.

## Notificações

| Método | Rota                              | Permissão   |
| ------ | --------------------------------- | ----------- |
| GET    | `/notifications`                  | autenticado |
| POST   | `/notifications/:id/read`         | autenticado |
| POST   | `/notifications/read-all`         | autenticado |
| POST   | `/notifications/read-by-resource` | autenticado |

Detalhes e motivos em [ADR-0017](adr/0017-notificacoes-no-app.md). Notificação é do usuário, então
as rotas não usam `X-Condominium-Id`; o payload traz `resourceId` e `condominiumId`.

- `GET /notifications` lista as do usuário, mais novas primeiro, e aceita `unreadOnly`.
- `type` é o nome do evento de origem: `communication.published`, `reservation.pending`,
  `reservation.approved`, `reservation.rejected`, `reservation.cancelled`, `reservation.expired`,
  `people.request.created` e `people.request.reviewed`.
- A notificação chega pela fila, alguns instantes depois do evento. Marcar notificação de outro
  usuário responde 404 `NOTIFICATION_NOT_FOUND`; `read-all` responde `{ updated }`.
- `read-by-resource` recebe `{ resourceId }` e marca como lidas as notificações do usuário que vieram
  daquele recurso, de qualquer tipo; a tela chama ao abrir o comunicado pela lista. Responde
  `{ updated }`, zero quando não havia nada a ler.

## Administração / Auditoria / Plataforma

| Método | Rota                     | Permissão     |
| ------ | ------------------------ | ------------- |
| GET    | `/audit-logs`            | `audit.read`  |
| GET    | `/roles`                 | `role.manage` |
| POST   | `/roles`                 | `role.manage` |
| PATCH  | `/roles/:id/permissions` | `role.manage` |
| POST   | `/platform/tenants`      | plataforma    |
| POST   | `/platform/plans`        | plataforma    |

As rotas de plataforma estão detalhadas em "Plataforma", abaixo.

### Papéis e permissões

Matriz padrão e motivos em [ADR-0009](adr/0009-rbac-e-contexto-de-condominio.md).

- Papéis padrão por condomínio: `sindico` (tudo do condomínio), `administrador` (operação, sem
  `role.manage`, `audit.read` e `condominium.manage`) e `morador` (autoatendimento, sem aprovar reserva).
- `POST /roles` recebe `{ name, permissionKeys }` e `PATCH /roles/:id/permissions` recebe
  `{ permissionKeys }`; as chaves precisam existir no catálogo.
- Nome repetido no condomínio responde 409 `ROLE_NAME_TAKEN`; papel padrão do sistema responde
  403 `SYSTEM_ROLE_IMMUTABLE`; misturar permissão de plataforma com papel de condomínio responde
  400 `ROLE_PERMISSION_SCOPE`.

### Membros

Detalhes e motivos em [ADR-0020](adr/0020-membros-e-capacidade-administrativa.md). As rotas usam o
header `X-Condominium-Id` e exigem `role.manage`, que por padrão é só do administrador
(ADR-0030).

| Método | Rota                          | Permissão     |
| ------ | ----------------------------- | ------------- |
| GET    | `/members`                    | `role.manage` |
| PUT    | `/members/:id/roles`          | `role.manage` |
| POST   | `/members/:id/suspend`        | `role.manage` |
| POST   | `/members/:id/reactivate`     | `role.manage` |
| POST   | `/members/:id/password-reset` | `role.manage` |

- `GET /members` lista os membros do condomínio por nome, com `fullName`, `email`, `userStatus`,
  `status` (`ACTIVE` ou `SUSPENDED`), `roles` e `personId`, a pessoa do acesso, que é quem se vincula
  a uma unidade em `POST /residents/:personId/link-unit`. Aceita `status`, `roleId` e a paginação
  padrão. CPF e telefone não aparecem.
- `PUT /members/:id/roles` recebe `{ roleIds }` com ao menos um papel e substitui a lista inteira.
  Papel de outro condomínio responde 400 `ROLE_NOT_FOUND`; membro de outro condomínio, 404
  `MEMBER_NOT_FOUND`.
- Membro suspenso perde o acesso só a este condomínio: as rotas dele respondem 403
  `MEMBERSHIP_REQUIRED` até a reativação.
- `POST /members/:id/password-reset` manda ao membro o mesmo link de "Esqueci minha senha", para o
  email do acesso dele, e responde `{ delivery }`: `SENT`, `EMAIL_DISABLED` (o ambiente não envia
  email) ou `TOO_MANY_REQUESTS` (a conta já recebeu três links na última hora). A administração não
  vê o link nem a senha. Membro suspenso ou de acesso inativo responde 409
  `PASSWORD_RESET_NOT_ALLOWED`; o envio fica na auditoria (ADR-0035).
- RN-065: troca de papéis, suspensão ou `PATCH /roles/:id/permissions` que deixaria o condomínio sem
  membro ativo com `role.manage` responde 409 `ADMINISTRATIVE_CAPACITY_REQUIRED`.

### Auditoria

Detalhes e motivos em [ADR-0019](adr/0019-auditoria-por-eventos.md). A rota usa o header
`X-Condominium-Id` e lista só as entradas daquele condomínio, mais recentes primeiro.

- `GET /audit-logs` aceita `resource`, `resourceId`, `actorUserId`, `from` e `to` (período
  semiaberto), além da paginação padrão.
- Cada entrada traz `action` (o nome do evento, como `reservation.approved`), `resource`,
  `resourceId`, `actorUserId`, `actorName` (nome de quem fez, para a trilha ser lida sem cruzar
  ids), `before`, `after`, `requestId` e `createdAt`.
- `requestId` é o mesmo `x-request-id` da resposta e dos logs da requisição que fez a ação. Ação
  feita por job vem sem `actorUserId` nem `actorName` e com `requestId` `job:<nome>:<id>`.

## Plataforma

Detalhes e motivos em [ADR-0021](adr/0021-plataforma-tenants-planos-e-assinaturas.md). As rotas
usam permissão de papel global (ADR-0009) e não têm `X-Condominium-Id`.

| Método | Rota                                                | Permissão                |
| ------ | --------------------------------------------------- | ------------------------ |
| POST   | `/platform/tenants`                                 | `platform.tenant.manage` |
| GET    | `/platform/tenants`                                 | `platform.tenant.manage` |
| GET    | `/platform/tenants/:id`                             | `platform.tenant.manage` |
| PATCH  | `/platform/tenants/:id`                             | `platform.tenant.manage` |
| POST   | `/platform/tenants/:id/subscriptions`               | `platform.tenant.manage` |
| PATCH  | `/platform/subscriptions/:id`                       | `platform.tenant.manage` |
| POST   | `/platform/plans`                                   | `platform.plan.manage`   |
| GET    | `/platform/plans`                                   | `platform.plan.manage`   |
| PATCH  | `/platform/plans/:id`                               | `platform.plan.manage`   |
| POST   | `/platform/condominiums/:condominiumId/invitations` | `platform.tenant.manage` |

- A lista de tenants traz situação, quantidade de condomínios e a assinatura aberta, sem dado
  pessoal (RN-072). O tenant que abriga usuário com papel de plataforma não aparece e responde 403
  `PLATFORM_TENANT_IMMUTABLE` a qualquer mudança.
- `PATCH /platform/tenants/:id` recebe `{ name?, status? }`. `SUSPENDED` e `CANCELLED` cortam o
  acesso dos usuários do tenant; cancelado é definitivo (409 `TENANT_INVALID_TRANSITION`).
- `POST /platform/plans` recebe `{ name, price, limits? }`, com `price` em texto (`"149.90"`, até duas
  casas). Nome repetido responde 409 `PLAN_NAME_TAKEN`. `limits` é guardado e devolvido, mas ainda
  não é aplicado.
- `POST /platform/tenants/:id/subscriptions` recebe `{ planId, status, currentPeriodEnd }`, com
  `status` `TRIALING` ou `ACTIVE`. Tenant com assinatura aberta responde 409
  `SUBSCRIPTION_ALREADY_OPEN`; tenant cancelado, 409 `TENANT_CANCELLED`; plano inexistente, 400
  `PLAN_NOT_FOUND`.
- `PATCH /platform/subscriptions/:id` registra o que a cobrança externa informou: `status`,
  `currentPeriodEnd` e troca de `planId`. Não se volta a `TRIALING`, e cancelada não muda mais (409
  `SUBSCRIPTION_INVALID_TRANSITION`).
- `POST /platform/condominiums/:condominiumId/invitations` recebe `{ fullName, email, cpf, phone? }`
  e convida o primeiro administrador: o aceite concede o papel `administrador`, que convida o
  síndico (ADR-0030). Condomínio inexistente responde
  404 `CONDOMINIUM_NOT_FOUND`; tenant que não está ativo, 409 `TENANT_NOT_ACTIVE`. A plataforma não
  ganha acesso ao condomínio (RN-071).

## Paginação (padrão em toda listagem)

`GET /resource?page=1&limit=20&sort=field:asc`
Resposta: `{ "data": [...], "meta": { "page": 1, "limit": 20, "total": 123 } }`

Helper em `apps/api/src/core/pagination`. `page` começa em 1, `limit` vai até 100 (padrão 20) e
`sort` aceita `campo:asc` ou `campo:desc` apenas para os campos que o endpoint declara na
allowlist; qualquer outro campo responde 400 `VALIDATION_ERROR`. Filtro de listagem estende
`PageQueryDto` no mesmo DTO, porque a validação rejeita campo fora do DTO da query.

## Health

Fora do prefixo `/api/v1`, com `Cache-Control: no-store` e sem rate limiting.

| Rota                | Verifica                                                                             | Sucesso                                                                                  | Falha                                            |
| ------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `GET /health/live`  | processo respondendo                                                                 | 200 `{ "status": "ok" }`                                                                 | nunca depende de terceiros                       |
| `GET /health/ready` | Postgres (`SELECT 1`), Redis (`PING`) e filas (cliente `ready`), timeout de 3 s cada | 200 `{ "status": "ok", "info": { "database": {...}, "redis": {...}, "queues": {...} } }` | 503 `SERVICE_UNAVAILABLE`, sem detalhes internos |

A checagem de filas usa o status do cliente de cada fila do catálogo `QUEUES` (ADR-0015).
