# ADR-0019: Auditoria por eventos e contexto da requisição

- Status: aceita
- Data: 2026-09-29
- Contexto: `docs/01-domain-model.md` (seções 2.9 e 6), `docs/04-api.md`, `docs/06-observability.md`,
  ADR-0010, ADR-0015

## Contexto

docs/01 define `AuditLog` como registro append-only com ator, requisição, antes e depois, e lista a
auditoria como consumidora dos eventos de reserva, do aceite de convite, da revisão de pedido, dos
vínculos com unidade e da mudança de permissão. Os eventos não carregam quem agiu nem em qual
requisição, e a trilha precisa dos dois: o ator para responder quem fez, e o `requestId` para cruzar
a entrada com o log da mesma requisição. Jobs agem sem usuário por trás.

## Decisões

### 1. Consumidor de eventos, não chamada nos use cases

`AuditEventsListener` assina os eventos publicados depois do commit (ADR-0010), e nenhum use case
sabe que a auditoria existe. O publicador espera os consumidores, então a entrada já está gravada
quando a resposta sai. Falha ao gravar é logada e não desfaz a ação, que já foi commitada.

### 2. Ator e requisição pelo contexto da requisição

`core/context/request-context.ts` guarda `{ requestId, userId, tenantId }` em `AsyncLocalStorage`.
Um middleware abre o contexto em toda requisição com o mesmo id que o pino atribuiu (o
`x-request-id` devolvido ao cliente), e o `JwtAuthGuard` preenche o ator depois de validar o token.
O listener roda na mesma cadeia assíncrona do use case e lê o contexto.

Na rota pública de aceite de convite não há token: o ator é o próprio convidado, achado pela pessoa
do evento.

### 3. Job com contexto próprio

Os processors abrem um contexto `job:<nome>:<id>` sem ator. A expiração feita pelo job entra na
trilha sem ator e com o id do job. Entrada publicada fora de qualquer contexto recebe
`system:<uuid>`, porque `requestId` é obrigatório.

### 4. Mudança de permissão com antes e depois

`Role.replacePermissions` registra `RolePermissionsChanged` (`identity.role.permissions-changed`, o
`PermissionChanged` de docs/01) só quando o conjunto muda, com as chaves ordenadas. A trilha guarda
`{ permissions }` em `before` e `after`.

### 5. O que entra na trilha

Os eventos com consumidor Audit em docs/01, mais `communication.published`, que é operação
administrativa (fase 10 do plano, "eventos e operações admin"). A ação é o nome do evento, e o
recurso é `reservation`, `invitation`, `role`, `request`, `person-unit` ou `communication`.

### 6. Leitura

`GET /audit-logs` exige `audit.read` e lista só o condomínio do contexto, da mais recente para a
mais antiga, com filtro por recurso, id do recurso, ator e período semiaberto.

## Alternativas consideradas

- **Ator dentro de cada evento**: mudaria a assinatura de todo evento e de todo use case por causa
  de uma preocupação transversal, e ainda não resolveria o `requestId`.
- **Gravar a auditoria dentro do use case**: acopla todo módulo ao de auditoria e duplica a
  chamada em cada ação.
- **Interceptor HTTP**: enxerga a rota, não o fato de domínio. Não veria a expiração feita pelo job
  nem o antes e depois da permissão.

## Consequências

- Ação auditável nova é um evento de domínio com um handler no listener.
- A gravação soma um insert e a leitura do tenant do condomínio à requisição, depois do commit.
- A entrega é in-process, como os outros consumidores: se o processo cair entre o commit e o insert,
  a entrada se perde. Outbox entra quando algum consumidor precisar de entrega garantida (ADR-0010).
- Cobertura: unitário do listener, integração do repositório (filtros, ordem e paginação) e E2E-14
  (aprovação com ator e o mesmo `x-request-id`, expiração pelo job sem ator, mudança de permissão
  com antes e depois, morador sem acesso).
