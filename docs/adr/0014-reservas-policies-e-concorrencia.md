# ADR-0014: Reservas, policies e concorrência

- Status: aceita
- Data: 2026-09-29
- Contexto: `docs/01-domain-model.md` (seções 2.6, 4, 5 e 7), `docs/04-api.md`, ADR-0004, ADR-0010,
  ADR-0013

## Contexto

Reserva é o núcleo do produto e a área de maior risco (CLAUDE.md, "três áreas que exigem cuidado
redobrado"). As regras de negócio pedem que a reserva pertença à unidade e registre quem pediu
(RN-037), que os limites sejam configuráveis (RN-038), que não haja reservas conflitantes
(RN-039) validadas no backend (RN-040), que a pendente segure o horário por tempo limitado e expire
(RN-041 a RN-043), que a aprovação dependa de permissão (RN-044, RN-045) e que o cancelamento seja
configurável (RN-046). Faltava decidir como as regras são aplicadas, o que acontece em corrida e
alguns detalhes que a documentação não fechava.

## Decisões

### 1. Uma policy pura por regra

Cada regra fica em `reservation/domain/policies/`, uma por arquivo, com o nome de docs/01:
`SpaceCapacityPolicy`, `ReservationAdvancePolicy`, `ReservationDurationPolicy`,
`ReservationLimitPolicy`, `ReservationCancellationPolicy`, `ApprovalPolicy` e
`NoConflictingReservationSpecification`. Todas leem só a configuração do espaço; nenhum número de
regra existe no código.

Violação de regra configurável responde 422 `RESERVATION_POLICY_VIOLATION`, com a regra na mensagem
e o campo em `details` (`guests`, `startAt`, `endAt`, `unitId`). 422 separa "pedido bem formado que
a regra do espaço recusa" do 400 de entrada malformada. Para isso, todo `DomainError` pode declarar
`field`, que o envelope de erro expõe como `details`.

### 2. Reserva ocupa um horário da grade

A disponibilidade monta a grade do dia a partir da abertura, em passos da duração da reserva, e a
reserva só é aceita se o período for exatamente um desses horários (`Space.offersSlot`). Sem isso,
uma reserva às 19h num dia com grade de 13h, 17h e 21h derrubaria dois horários e fragmentaria a
agenda. Com isso, o que a disponibilidade mostra é exatamente o que dá para reservar.

A grade parte do horário programado, e não da janela que sobra depois de um bloqueio, para um
bloqueio não deslocar os horários do resto do dia. Isso refina o `slots` descrito no ADR-0013.

Consequência para o conflito: dois horários da grade nunca se sobrepõem, então conflito só existe
no mesmo horário.

### 3. Limite por unidade no mês local

`reservationLimit` conta as reservas da unidade no mesmo espaço dentro do mês local da reserva, no
fuso do condomínio, considerando `PENDING`, `CONFIRMED` e `COMPLETED`. Cancelada, rejeitada e
expirada não contam. Os docs falam em "limite por período" sem definir o período; mês é o recorte
mais comum em regulamento de condomínio. Se um condomínio precisar de outro período, o período vira
configuração do espaço.

### 4. Pendente com prazo

Espaço com aprovação cria a reserva `PENDING` com `expiresAt = agora + RESERVATION_PENDING_TTL_MINUTES`
(padrão 24 horas), nunca depois do início da reserva. Aprovar depois do prazo responde 409
`RESERVATION_EXPIRED`. `ExpireReservationsUseCase` expira as vencidas e é idempotente: rodar duas
vezes não duplica evento. O job BullMQ que o chama entra no próximo PR.

### 5. Concorrência em duas camadas

A checagem de aplicação (`findActiveOverlapping`) responde cedo e com erro claro. A garantia é a
constraint `reservations_no_overlap`: quando duas reservas passam juntas pela checagem, o Postgres
recusa a segunda com SQLSTATE 23P01, e o repositório traduz para 409 `RESERVATION_CONFLICT`.

A detecção lê o campo estruturado do erro que o adapter pg entrega ao Prisma 7
(`meta.driverAdapterError.cause.code === '23P01'` e o nome da constraint na mensagem original),
e não o texto da mensagem inteira. O formato foi conferido contra o banco antes de escrever o
tradutor, e o teste de integração força a corrida com a checagem de aplicação desligada.

### 6. Quem pode o quê

Morador reserva para unidade onde tem vínculo aberto (RN-037) e vê só as reservas dessas unidades.
Quem tem `reservation.approve` administra reservas: reserva para qualquer unidade do condomínio, vê
todas e cancela mesmo fora da política de cancelamento. Morador cancela só a própria reserva e
dentro da política. Reserva fora do escopo do usuário responde como inexistente, para não confirmar
que o id existe.

### 7. Fronteira com os outros módulos

O domínio de reserva não importa o domínio de espaço. `ReservableSpaceCatalog` entrega a visão que
a reserva precisa (regras e `offersSlot`), e `UnitAccess` responde vínculo e existência de unidade,
os dois com adaptadores de infraestrutura sobre os repositórios exportados (padrão do ADR-0011).
A conta de antecedência saiu de `space/domain` para `shared/domain/advance-window.ts`, porque
disponibilidade e reserva aplicam a mesma regra.

`DebtReservationPolicy` é um port com implementação padrão que sempre permite (RN-052, RN-053):
quando existir módulo financeiro, só a implementação muda.

## Consequências

- Mudar regra de reserva é mudar a configuração do espaço, não o código.
- Espaço com grade que não fecha na duração (abre 16h, fecha 22h, reserva de 4h) perde o resto do
  dia; o síndico ajusta horário ou duração.
- Os fluxos oficiais E2E-02, E2E-03, E2E-05 e E2E-06 estão cobertos; E2E-04 depende do job.
