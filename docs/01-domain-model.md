# Condomín.io — Documento 01: Domain Model

Baseline de engenharia — Agosto de 2026
Fonte: 00-05 (documentação consolidada) + master spec.

## 1. Aggregates e seus roots

| Aggregate           | Root          | Entidades internas                                | Por quê é um aggregate                                                                                                |
| ------------------- | ------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Tenant              | Tenant        | —                                                 | Fronteira de isolamento SaaS                                                                                          |
| Condominium         | Condominium   | Block, Unit                                       | Unit/Block só existem no contexto de um condomínio; mudanças de settings afetam ambos                                 |
| Person              | Person        | —                                                 | Identidade física, independente de User                                                                               |
| Identity            | User          | CondominiumMembership, MembershipRole             | Acesso e papéis são alterados sempre via User/Membership, nunca soltos                                                |
| Unit                | Unit          | PersonUnit, ParkingSpace, Vehicle                 | Vínculos, vagas e veículos só fazem sentido presos à unidade e ao seu histórico                                       |
| Space               | Space         | SpaceSchedule, SpaceScheduleException, SpaceBlock | Regras de disponibilidade do espaço não podem ser alteradas fora do root (evita horário inconsistente)                |
| Reservation         | Reservation   | ReservationGuest, ReservationVisitorVehicle       | Convidados/veículos não têm existência própria fora da reserva; toda regra de capacidade/conflito é resolvida no root |
| Communication       | Communication | CommunicationAudience                             | Audiência é parte do ato de publicar, não editável isoladamente depois                                                |
| Invitation          | Invitation    | —                                                 | Ciclo de vida próprio (token, expiração)                                                                              |
| Request             | Request       | —                                                 | Fluxo de aprovação próprio, referencia outras entidades por id                                                        |
| AuditLog            | AuditLog      | —                                                 | Append-only, nunca é root de nada                                                                                     |
| Plan / Subscription | Subscription  | —                                                 | Escopo de billing da plataforma, fora do domínio operacional do condomínio                                            |

Regra geral (RN e seção 40 do master spec): nenhuma entidade interna de um aggregate é
modificada diretamente por um Use Case — sempre passa pelo root (ex.: não existe
`ReservationGuestRepository.update()`; existe `Reservation.addGuest()` +
`ReservationRepository.save(reservation)`).

## 2. Entidades (por módulo)

### 2.1 Identity / Access

- **Tenant**(id, name, status, createdAt)
- **Person**(id, tenantId, fullName, birthDate?, phone?, cpfHash?, cpfLast4?, createdAt, updatedAt)
  — CPF nunca fica em texto puro fora de uso pontual (ver VO CPF). `cpfHash` é HMAC-SHA256 com
  segredo da aplicação e é **único por tenant** (`[tenantId, cpfHash]`), nunca global — ver ADR-0004.
- **User**(id, tenantId, personId, email, passwordHash, status[ACTIVE|INVITED|BLOCKED], lastLoginAt?)
  — `email` é único na plataforma, não por tenant: o login não informa tenant (ADR-0008).
- **RefreshToken**(id, userId, familyId, tokenHash, expiresAt, createdAt, revokedAt?, replacedByTokenId?)
  — sessão de refresh; só o hash é guardado, a rotação marca o anterior como substituído e o reuso
  de um token já substituído revoga a família inteira do login (ADR-0008).
- **PasswordReset**(id, userId, tokenHash, expiresAt, createdAt, usedAt?) — pedido de recuperação de
  acesso por email. O link leva o token e o banco guarda só o hash; vale `PASSWORD_RESET_TTL_MINUTES`
  e uma vez só, e o pedido novo encerra os anteriores. Só conta ativa de tenant ativo recebe o link,
  no máximo três por hora, e usar o link troca a senha e derruba todas as sessões, como a troca de
  senha (ADR-0028).
- **CondominiumMembership**(id, userId, condominiumId, status[ACTIVE|SUSPENDED], createdAt)
  — é o que torna "um usuário pode ter papéis diferentes por condomínio" (RN-061) possível.
  Quem tem `role.manage` troca os papéis do membro (a lista inteira, nunca vazia) e suspende ou
  reativa o vínculo; membro suspenso perde o acesso só àquele condomínio (ADR-0020).
- **Role**(id, condominiumId? [null = role global da plataforma], name, isSystemDefault)
- **Permission**(id, key) — catálogo fixo, ex. `reservation.approve`.
- **RolePermission**(roleId, permissionId) — N:N.
- **MembershipRole**(membershipId, roleId) — N:N (uma membership pode ter mais de um role).
- **UserRole**(userId, roleId) — papéis globais de plataforma, atribuídos direto ao usuário porque
  admin de plataforma não tem membership em condomínio (ADR-0009).
  O catálogo de permissões e os papéis padrão (`sindico`, `administrador`, `morador`) vivem em
  `identity/domain/permissions.ts` e são criados pelo seed. O administrador tem todas as
  permissões do condomínio, e o síndico todas menos `role.manage` (ADR-0030).
- **Invitation**(id, tenantId, condominiumId, personId, email/phone, tokenHash, status[PENDING|ACCEPTED|EXPIRED|CANCELLED], context, roleId?, expiresAt, createdAt, usedAt?)
  Só o hash do token é guardado; o token em texto volta uma única vez para quem convidou
  repassar o link. O aceite ativa o `User`, cria a `CondominiumMembership` com o papel do convite
  (sem papel, `morador`) e consome o convite na mesma transação (ADR-0010). Convidar já com papel
  é atribuir papel e exige `role.manage` (ADR-0020). Validade padrão de 72 horas
  (`INVITATION_TTL_HOURS`); convite vencido é gravado como `EXPIRED`.

### 2.2 Condomínio / Estrutura

- **Condominium**(id, tenantId, name, legalName, document, phone?, email?, address(VO), settings(jsonb), timezone, status, createdAt, updatedAt)
  Criar um condomínio também cria os papéis padrão `sindico`, `administrador` e `morador` na mesma
  transação, senão o primeiro convite não teria papel para atribuir. `document` é CNPJ validado
  (VO Cnpj) e único por tenant; `settings` segue opaco, com default `{}`, até existir a primeira
  chave de configuração (ADR-0011). `timezone` é fuso IANA (VO TimeZone, padrão
  `America/Sao_Paulo`) e é o que interpreta toda hora local do condomínio (ADR-0013).
- **Block**(id, condominiumId, name): opcional para o condomínio, mas, a partir do primeiro bloco,
  toda Unit fica em um (`UNIT_BLOCK_REQUIRED`). O primeiro bloco recebe as unidades que estavam sem
  bloco, e a unidade muda de bloco sem mudar de id (ADR-0029). Só a unidade sem histórico (nunca teve
  morador, reserva nem veículo, sem vaga ligada e fora do público de comunicados) pode ser
  excluída, e a exclusão é auditada (ADR-0034).
- **Unit**(id, condominiumId, blockId?, identifier[ex. "101"], type[APARTMENT default], status, createdAt)
  O identificador repete entre blocos diferentes, nunca dentro do mesmo bloco, e as unidades sem
  bloco disputam o mesmo espaço de identificadores (`NULLS NOT DISTINCT`, ADR-0004). A estrutura
  pode ser criada em lote, a mesma lista em vários blocos, pulando o que já existe.

### 2.3 Pessoas ↔ Unidades

- **PersonUnit**(id, personId, unitId, relationType[OWNER|RESIDENT|TENANT|DEPENDENT], startDate, endDate?, createdAt)
  — histórico nunca é apagado; RN-008 (não morar em 2 unidades ao mesmo tempo) é uma invariante
  de domínio validada na criação, não uma constraint pura de banco (depende de "residente" x "proprietário").
  Encerrar é preencher `endDate`; datas de vínculo não têm hora e trafegam como `YYYY-MM-DD`
  (ADR-0012).
- **Request**(id, condominiumId, requestedByUserId, type, payload(jsonb), status[PENDING|APPROVED|REJECTED], reviewedByUserId?, reviewedAt?, createdAt)
  Morador não edita o próprio cadastro direto (RN-019): pede, e quem tem `request.review` analisa
  (RN-020). No MVP o único tipo é `RESIDENT_UPDATE` (nome e telefone), e aprovar aplica a mudança
  na mesma transação (ADR-0012).

### 2.4 Garagem

- **ParkingSpace**(id, unitId?, condominiumId, identifier, createdAt, updatedAt): estrutura do
  condomínio, como bloco e unidade. Identificador em maiúsculas e único no condomínio; pode estar
  ligada a uma unidade ou a nenhuma (RN-026). Cria e liga quem tem `condominium.manage`.
- **Vehicle**(id, unitId, plate(VO LicensePlate), model?, color?, createdAt): preso à unidade, sem
  limite fixo (RN-028), e a mesma placa não se repete na mesma unidade. Morador cadastra, vê e remove
  só nas unidades com vínculo aberto (RN-027, RN-022); quem tem `resident.update` gere todas
  (ADR-0022).

### 2.5 Espaços

- **Space**(id, condominiumId, name, type/category, capacity, guestLimit, approvalRequired, reservationMode[FIXED|FULL_PERIOD], reservationDuration?, minimumAdvance, maximumAdvance, cancellationPolicy(jsonb), reservationLimit, fee?, status, createdAt)
- **SpaceSchedule**(id, spaceId, weekday[0-6], startTime, endTime)
- **SpaceScheduleException**(id, spaceId, date, isClosed, startTime?, endTime?)
- **SpaceBlock**(id, spaceId, startAt, endAt, reason, createdBy)

  Horários da grade e das exceções são hora local do condomínio, de `00:00` a `24:00`; fim antes
  do início termina no dia seguinte, e a faixa pertence ao dia em que começa (ADR-0033). A grade
  semanal é substituída inteira e não aceita faixas sobrepostas, nem a que passa da meia-noite com
  a do dia seguinte; exceção é uma por data e fecha o dia ou troca o horário dele. Regras do espaço são
  validadas em conjunto (VO SpaceRules): limite de convidados não passa da capacidade, antecedência
  máxima não fica abaixo da mínima. Bloqueio não pode cobrir reserva ativa (ADR-0013).

### 2.6 Reservas

- **Reservation**(id, condominiumId, spaceId, unitId, requestedByUserId, status[PENDING|CONFIRMED|REJECTED|CANCELLED|EXPIRED|COMPLETED], startAt, endAt, expiresAt?, guestCount, createdAt, updatedAt)
- **ReservationGuest**(id, reservationId, name, phone?)
- **ReservationVisitorVehicle**(id, reservationId, plate(VO), model?)

  A reserva ocupa exatamente um horário da grade do espaço: no modo `FIXED`, um bloco a partir da
  abertura em passos de `reservationDuration`; no `FULL_PERIOD` ("dia inteiro"), a faixa de
  funcionamento inteira do dia (ADR-0033). Pendente tem `expiresAt` (padrão 24 horas, nunca depois do início) e
  expira para `EXPIRED`, liberando o horário. `guestCount` é o número de convidados listados. Placa
  é o VO LicensePlate, antiga ou Mercosul, sem repetição na mesma reserva (ADR-0014).

### 2.7 Comunicação / Notificação

- **Communication**(id, condominiumId, title, body, publishedAt?, createdBy)
- **CommunicationAudience**(id, communicationId, scope[CONDOMINIUM|BLOCK|UNIT|USERS], targetId?)
- **CommunicationImage**(id, communicationId, contentType[JPEG|PNG|WebP], data[base64], sizeBytes,
  createdAt): até 5 por comunicado, de até 1 MB, com o conteúdo conferido pela assinatura do
  arquivo. Faz parte do que se publica: só entra e sai no rascunho (ADR-0032).

  Rascunho é editável inteiro; publicado é definitivo. Público vazio é recusado, condomínio
  inteiro absorve os outros destinos e todo alvo pertence ao condomínio do comunicado. O alcance do
  usuário é calculado na leitura pelos vínculos abertos: condomínio, unidades, blocos dessas
  unidades e ele mesmo (RN-055, ADR-0016).

- **Notification**(id, tenantId, userId, type, payload(jsonb), sourceKey, createdAt, readAt?)
- **NotificationDelivery**(id, notificationId, channel[EMAIL|WHATSAPP|SMS|PUSH], status[PENDING|SENT|FAILED], attemptedAt?, errorReason?)

  No MVP o canal é a notificação no app. `sourceKey` identifica o evento de origem e é único por
  usuário, o que torna a distribuição idempotente. O payload carrega só ids. `NotificationDelivery`
  fica sem linhas até existir provedor de email ou WhatsApp (ADR-0017).

### 2.8 Solicitações

- **Request**(id, condominiumId, requestedByUserId, type[RESIDENT_UPDATE|RESIDENT_CREATE|VEHICLE_UPDATE|...], payload(jsonb), status[PENDING|APPROVED|REJECTED], reviewedByUserId?, reviewedAt?, createdAt)

### 2.9 Auditoria

- **AuditLog**(id, tenantId, condominiumId?, actorUserId?, action, resource, resourceId, before(jsonb)?, after(jsonb)?, requestId, createdAt)

Gravado pelo consumidor dos eventos da seção 6 (ADR-0019). Ator e `requestId` vêm do contexto da
requisição que publicou o evento; ação feita por job fica sem ator e com `requestId`
`job:<nome>:<id>`.

### 2.10 Plataforma / SaaS

- **Tenant**: `ACTIVE`, `SUSPENDED` ou `CANCELLED`; cancelado é definitivo. Tenant que não está
  ativo não abre sessão (login, refresh e aceite de convite respondem 403 `TENANT_ACCESS_BLOCKED`)
  e perde as rotas de condomínio na hora; token já emitido vale até vencer (15 minutos). O tenant
  que abriga usuário com papel de plataforma não aparece na lista nem muda de situação (ADR-0021).
- **Plan**(id, name, limits(jsonb), price, createdAt, updatedAt): nome único; preço em reais com
  até duas casas; `limits` é opaco, porque os limites comerciais ainda são decisão em aberto.
- **Subscription**(id, tenantId, planId, status[TRIALING|ACTIVE|PAST_DUE|CANCELLED], currentPeriodEnd, createdAt, updatedAt)
  No máximo uma não cancelada por tenant (índice único parcial). A cobrança é externa no MVP: a
  plataforma registra o que o provedor informou, e a situação da assinatura não muda o acesso;
  quem corta o acesso é a suspensão do tenant (ADR-0021).

## 3. Value Objects

Critério aplicado (seção 41 do master spec: só criar VO se justifica invariante ou
comportamento, não por "estética DDD"):

| VO                                    | Justificativa                                                                                                                  | Não vira VO                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| **CPF**                               | Formato + dígito verificador + regra de exposição (mascarar, nunca logar) + derivação do `cpfHash` via HMAC-SHA256 com segredo | —                                                                                |
| **Phone**                             | Formato E.164 + normalização                                                                                                   | —                                                                                |
| **Email**                             | Formato + normalização (lowercase)                                                                                             | —                                                                                |
| **Password**                          | Tamanho de 10 a 128 caracteres, recusa só espaços e nunca serializa o valor; sem regra de composição (ADR-0010)                |                                                                                  |
| **LicensePlate**                      | Formato Mercosul/antigo + normalização (uppercase, sem espaço)                                                                 | —                                                                                |
| **DateRange** (`startAt`/`endAt`)     | Reservation e SpaceBlock: precisa validar `end > start` e checar overlap                                                       | —                                                                                |
| **TimeRange** (`startTime`/`endTime`) | SpaceSchedule / exceções: comparação de horário sem data                                                                       | —                                                                                |
| **Address**                           | Virou VO: valida UF e CEP e é persistido como jsonb em uma coluna só (ADR-0011)                                                |                                                                                  |
| **Cnpj**                              | Formato + dígito verificador do documento do condomínio; sem mascaramento, não é dado pessoal                                  |                                                                                  |
| **Money**                             | Não há cobrança processada no MVP (RN-047)                                                                                     | **Não criar agora** — `fee` fica como decimal simples até existir Charge/Payment |

## 4. Policies (regras configuráveis, não hardcoded)

- **SpaceCapacityPolicy** — valida `guestCount <= space.capacity` e `<= space.guestLimit`.
- **ReservationAdvancePolicy**: valida `minimumAdvance <= (startAt - now) <= maximumAdvance`. A conta vive em `shared/domain/advance-window.ts` (`isWithinAdvance`), usada pela disponibilidade e pela reserva.
- **ReservationDurationPolicy**: no modo `FIXED`, a reserva tem exatamente `reservationDuration`;
  no `FULL_PERIOD` não se aplica, e a grade confere a faixa exata (ADR-0033).
- **ReservationLimitPolicy**: no máximo `reservationLimit` reservas da unidade no espaço dentro do mês local da reserva, contando `PENDING`, `CONFIRMED` e `COMPLETED`; sem limite configurado, não restringe (RN-038, ADR-0014).
- **ReservationCancellationPolicy**: o solicitante cancela se `allowCancellation` e se ainda faltam ao menos `minimumCancellationAdvance` minutos; quem tem `reservation.approve` cancela sempre.
- **ApprovalPolicy** — decide se reserva nasce `PENDING` (approvalRequired=true) ou pode ir direto a `CONFIRMED`.
- **DebtReservationPolicy** — interface preparada (RN-052/053); implementação default = "sempre permite" até existir módulo financeiro. Nunca acoplar Reservation ao FinancialModule diretamente.
- **PersonUnitConcurrencyPolicy**: impede a pessoa de morar em duas units ao mesmo tempo (RN-008). "Morar" é ocupação: `RESIDENT`, `TENANT` (locatário) e `DEPENDENT`. `OWNER` não é ocupação (RN-010), então vários vínculos de proprietário são permitidos, inclusive junto com a moradia em outra unit. Implementada em `people/domain/policies/person-unit-concurrency.policy.ts` (ADR-0012).
- **AdministrativeCapacityPolicy** (RN-065): o condomínio mantém ao menos um membro ativo, de usuário ativo, com `role.manage`. Troca de papéis, suspensão de membro e retirada de `role.manage` de um papel que deixariam o condomínio sem ninguém assim respondem 409 `ADMINISTRATIVE_CAPACITY_REQUIRED`. A checagem roda sob uma trava de transação por condomínio, para dois rebaixamentos simultâneos não passarem juntos. Implementada em `identity/domain/policies/administrative-capacity.policy.ts` (ADR-0020).
- **TenantIsolationPolicy** (cross-cutting, aplicada via Guard) — toda leitura/escrita valida `resource.tenantId === context.tenantId` e, quando aplicável, `resource.condominiumId` está entre os memberships ativos do usuário.

## 5. Specifications (composição de regras, usadas dentro das Policies/Use Cases)

- **SpaceIsOpenAtSpecification(space, dateRange)**: combina SpaceSchedule + SpaceScheduleException + SpaceBlock. Implementada como `Space.isOpenFor(period, timeZone)`: o período cabe inteiro numa janela aberta do dia local em que começa ou do anterior, cuja faixa pode passar da meia-noite.
- **NoConflictingReservationSpecification(space, dateRange)** — não existe outra reserva `PENDING`/`CONFIRMED` sobrepondo o período (ver §7 concorrência).
- **PersonHasActiveResidencySpecification(person)**: a pessoa tem vínculo de ocupação ativo na data de referência.
- **MembershipHasPermissionSpecification(membership, permissionKey)**.
- **InvitationIsValidSpecification(invitation)** — status `PENDING` e `expiresAt > now`.

## 6. Domain Events

| Evento                                | Disparado por                                          | Consumidores típicos  |
| ------------------------------------- | ------------------------------------------------------ | --------------------- |
| ReservationCreated                    | CreateReservationUseCase                               | Notification, Audit   |
| ReservationApproved                   | ApproveReservationUseCase                              | Notification, Audit   |
| ReservationRejected                   | RejectReservationUseCase                               | Notification, Audit   |
| ReservationCancelled                  | CancelReservationUseCase                               | Notification, Audit   |
| ReservationExpired                    | ExpireReservationUseCase (job)                         | Notification, Audit   |
| InvitationSent                        | CreateInvitationUseCase                                | Notification          |
| InvitationAccepted                    | AcceptInvitationUseCase                                | Audit                 |
| RequestCreated                        | CreateRequestUseCase                                   | Notification (admins) |
| RequestReviewed                       | ReviewRequestUseCase                                   | Notification, Audit   |
| CommunicationPublished                | PublishCommunicationUseCase                            | Notification, Audit   |
| PersonUnitLinked / PersonUnitUnlinked | CreateResident, LinkPersonToUnit, UnlinkPersonFromUnit | Audit                 |
| PermissionChanged                     | UpdateRolePermissionsUseCase                           | Audit                 |
| MembershipRolesChanged                | ReplaceMemberRolesUseCase                              | Audit                 |
| MembershipSuspended / Reactivated     | SuspendMemberUseCase, ReactivateMemberUseCase          | Audit                 |
| TenantCreated / TenantUpdated         | CreateTenantUseCase, UpdateTenantUseCase               | Audit                 |
| PlanChanged                           | CreatePlanUseCase, UpdatePlanUseCase                   | Audit                 |
| SubscriptionChanged                   | StartSubscriptionUseCase, UpdateSubscriptionUseCase    | Audit                 |
| ParkingSpaceChanged                   | CreateParkingSpaceUseCase, AssignParkingSpaceUseCase   | Audit                 |
| VehicleChanged                        | RegisterVehicleUseCase, RemoveVehicleUseCase           | Audit                 |

Eventos são publicados **depois** do commit da transação, nunca dentro da transação que ainda pode
sofrer rollback. No MVP a publicação usa barramento in-process (`DomainEventPublisher` sobre
`EventEmitter2`) e o nome do evento leva o prefixo do módulo (`identity.invitation.sent`); falha de
consumidor é logada e não propagada. Entrega garantida (outbox com BullMQ) entra quando o primeiro
consumidor precisar, trocando só a implementação do port. A transação é aberta pelo use case via
`TransactionRunner`, e os repositórios seguem o cliente corrente (ADR-0010).

`PermissionChanged` é publicado como `identity.role.permissions-changed`, só quando o conjunto de
permissões do papel muda, com as chaves de antes e de depois (ADR-0019).

## 7. Concorrência de reserva (regra crítica — RN-039/040)

Não confiar só em lock de aplicação/Redis. Estratégia em duas camadas:

1. **Aplicação**: `NoConflictingReservationSpecification` roda dentro da mesma transação
   que insere a reserva.
2. **Banco**: constraint de exclusão `reservations_no_overlap` (`EXCLUDE USING gist` com
   `space_id WITH =` e `tstzrange(start_at, end_at, '[)') WITH &&`) filtrando
   `status IN ('PENDING','CONFIRMED')`, via extensão `btree_gist`, mais
   `CHECK (end_at > start_at)`. Isso é a fonte final de verdade — mesmo uma race condition na
   aplicação é barrada pelo Postgres (SQLSTATE `23P01`), erro traduzido para
   `RESERVATION_CONFLICT`. O intervalo é semiaberto: reservas encostadas não conflitam.
   Coberto por `apps/api/test/integration/database-constraints.int-spec.ts`.
3. **Fila por espaço**: a gravação da reserva começa pegando a trava de transação do espaço
   (`pg_advisory_xact_lock`). Sem ela, duas gravações simultâneas podem se esperar na checagem da
   constraint, e o Postgres aborta uma por deadlock (40P01) em vez de responder 23P01. A trava só
   ordena as gravações; quem decide o conflito continua sendo a constraint (ADR-0018).

## 8. Multi-tenancy (regra crítica)

Toda entidade tenant-scoped carrega `tenantId` (direto ou via `condominiumId`).
Todo acesso passa por: `autenticação → membership ativa → permission → resource.tenantId/condominiumId`.
O tenant também precisa estar ativo: suspensão ou cancelamento pela plataforma corta a cadeia no
primeiro elo (ADR-0021).
Nunca expor `GET /resource/:id` sem essa cadeia (ver seção IDOR do master spec).
