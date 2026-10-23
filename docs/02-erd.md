# Condomín.io — Documento 03: ERD

```mermaid
erDiagram
    TENANT ||--o{ CONDOMINIUM : has
    TENANT ||--o{ PERSON : has
    TENANT ||--o{ USER : has
    TENANT ||--o{ SUBSCRIPTION : has
    PLAN ||--o{ SUBSCRIPTION : has

    CONDOMINIUM ||--o{ BLOCK : has
    CONDOMINIUM ||--o{ UNIT : has
    CONDOMINIUM ||--o{ ROLE : defines
    CONDOMINIUM ||--o{ CONDOMINIUM_MEMBERSHIP : has
    CONDOMINIUM ||--o{ SPACE : has
    CONDOMINIUM ||--o{ RESERVATION : has
    CONDOMINIUM ||--o{ COMMUNICATION : has
    CONDOMINIUM ||--o{ REQUEST : has
    CONDOMINIUM ||--o{ PARKING_SPACE : has
    CONDOMINIUM ||--o{ INVITATION : has

    BLOCK ||--o{ UNIT : contains

    UNIT ||--o{ PERSON_UNIT : links
    UNIT ||--o{ PARKING_SPACE : has
    UNIT ||--o{ VEHICLE : has
    UNIT ||--o{ RESERVATION : has

    PERSON ||--o| USER : "may have"
    PERSON ||--o{ PERSON_UNIT : links
    PERSON ||--o{ INVITATION : receives

    USER ||--o{ CONDOMINIUM_MEMBERSHIP : has
    USER ||--o{ REFRESH_TOKEN : "has sessions"
    USER ||--o{ PASSWORD_RESET_TOKEN : "requests reset"
    USER ||--o{ USER_ROLE : "has global roles"
    ROLE ||--o{ USER_ROLE : assigned
    USER ||--o{ RESERVATION : requests
    USER ||--o{ REQUEST : creates
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ AUDIT_LOG : performs

    CONDOMINIUM_MEMBERSHIP ||--o{ MEMBERSHIP_ROLE : has
    ROLE ||--o{ MEMBERSHIP_ROLE : assigned
    ROLE ||--o{ ROLE_PERMISSION : has
    ROLE |o--o{ INVITATION : "granted on accept"
    PERMISSION ||--o{ ROLE_PERMISSION : granted

    SPACE ||--o{ SPACE_SCHEDULE : has
    SPACE ||--o{ SPACE_SCHEDULE_EXCEPTION : has
    SPACE ||--o{ SPACE_BLOCK : has
    SPACE ||--o{ RESERVATION : hosts

    RESERVATION ||--o{ RESERVATION_GUEST : has
    RESERVATION ||--o{ RESERVATION_VISITOR_VEHICLE : has

    COMMUNICATION ||--o{ COMMUNICATION_AUDIENCE : targets
    COMMUNICATION ||--o{ COMMUNICATION_IMAGE : shows
    NOTIFICATION ||--o{ NOTIFICATION_DELIVERY : has
```

## Notas de leitura

- **Tenant → Condominium**: 1:N (um tenant pode ter mais de um condomínio no futuro, ex. administradoras — RN-071/futuro).
- **Condominium → Block**: 1:N, **opcional** (RN-003). `Unit.blockId` é nullable, mas só fica vazio
  enquanto o condomínio não tem bloco: o primeiro bloco recebe as unidades sem bloco (ADR-0029).
- **Communication → CommunicationImage**: 1:N, até 5, com o arquivo em base64 em `data` e CHECK de
  tipo e tamanho; só muda enquanto o comunicado é rascunho (ADR-0032).
- **Person ↔ User**: 1:0..1 — pessoa pode existir sem conta (dependente sem login, RN-011).
- **User → CondominiumMembership → Role**: caminho de autorização. Um `User` tem N `CondominiumMembership` (uma por condomínio em que participa), cada membership tem N `Role` via `MembershipRole`.
- **PersonUnit**: tabela de histórico (não é apagada); `endDate` nulo = vínculo ativo.
- **Reservation** é o aggregate mais sensível: liga `Space`, `Unit` e `User` (requestedBy), e é pai de `ReservationGuest`/`ReservationVisitorVehicle`.
- Constraint de **não sobreposição de reserva** (EXCLUDE gist por `space_id` + `tstzrange(start_at, end_at, '[)')` filtrando status ativo) e `CHECK (end_at > start_at)` não são representáveis em Mermaid/Prisma — estão no SQL da migration inicial, com referência canônica em `apps/api/prisma/migrations_manual/`.
- **User.email**: único na plataforma (não por tenant), porque o login recebe só email e senha (ADR-0008).
- **RefreshToken**: uma linha por token emitido; `familyId` liga as rotações de um mesmo login e `replacedByTokenId` identifica reuso.
- **PasswordResetToken**: um pedido de recuperação de acesso por linha, com o hash do token único; `usedAt` marca o uso ou o pedido novo que o substituiu, e a linha não é apagada (ADR-0028).
- **ParkingSpace `[condominium_id, identifier]`** e **Vehicle `[unit_id, plate]`**: únicos; a vaga tem
  índice por unidade para a listagem filtrada (ADR-0022).
- **Plan.name**: único. **Subscription**: no máximo uma não cancelada por tenant, pelo índice único
  parcial `subscriptions_one_open_per_tenant` (`WHERE status <> 'CANCELLED'`), que o Prisma não
  expressa e fica no SQL da migration (ADR-0021).
- **Invitation → Role**: 0..1. `role_id` é o papel que o aceite concede; nulo concede o papel
  `morador` (ADR-0020).
- **UserRole**: papéis globais (Role.condominiumId nulo) atribuídos direto ao usuário, para a administração da plataforma (ADR-0009).
- **Person.cpfHash**: único por tenant (`[tenant_id, cpf_hash]`), nunca global — evita vazamento de existência de CPF entre tenants (ADR-0004).
- **Nomenclatura física**: tabelas, colunas e enums em `snake_case`; instantes em `timestamptz` (ADR-0004).
- **Notification `[user_id, source_key]`**: único. `source_key` é o evento de origem, então a
  mesma notificação não é gravada duas vezes para o mesmo usuário (ADR-0017).
- **Condominium.timezone**: fuso IANA, padrão `America/Sao_Paulo`. `SpaceSchedule` e
  `SpaceScheduleException` guardam hora local (`"08:00"`), e é esse fuso que converte a hora local
  em instante (ADR-0013).
- **Space → SpaceSchedule / SpaceScheduleException / SpaceBlock**: filhos do aggregate `Space`.
  A grade é substituída inteira; exceção é única por `[space_id, date]`; bloqueio é histórico e
  não é apagado.
- **Unit `[condominiumId, blockId, identifier]`** e **Role `[condominiumId, name]`**: únicos com `NULLS NOT DISTINCT` — unidade sem bloco não repete identificador no condomínio e role global não repete nome (ADR-0004, C5).
