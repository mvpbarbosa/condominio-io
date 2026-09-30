# ADR-0015: Jobs e filas com BullMQ

- Status: aceita
- Data: 2026-09-29
- Contexto: `docs/01-domain-model.md` (seção 7), `docs/04-api.md` (health), `docs/05-testing-strategy.md`,
  ADR-0001, ADR-0014

## Contexto

A reserva pendente expira e libera o horário (RN-042, RN-043), e a confirmada que já terminou vira
`COMPLETED`. Os dois são trabalho periódico, fora de requisição. O stack prevê BullMQ sobre o Redis
que já existe (ADR-0001), e docs/05 exige que o job de expiração seja idempotente. Faltava decidir
como agendar sem duplicar em várias instâncias, como conviver com o Redis fora e como provar o
fluxo de ponta a ponta.

## Decisões

### 1. Filas em `core`, processors nos módulos

`core/queues` registra a conexão e as filas a partir de um catálogo único (`QUEUES`). Cada módulo
dono registra o processor dele. O health checa as filas pelo catálogo, sem depender dos módulos de
negócio.

### 2. Conexão dedicada

BullMQ 6 recebe uma instância ioredis própria, com `maxRetriesPerRequest: null` (exigido pelos
workers) e backoff até 10 segundos. O cliente Redis compartilhado da API continua com
`maxRetriesPerRequest: 1` para requisição falhar rápido. Job concluído fica no Redis só até os 100
mais recentes; falho, até os 500 mais recentes, para investigação.

### 3. Agendamento por job scheduler

`upsertJobScheduler` agenda `expire-pending` e `complete-finished` a cada
`RESERVATION_MAINTENANCE_INTERVAL_MS` (padrão 60 segundos). O agendamento é por nome: várias
instâncias da API fazendo upsert do mesmo scheduler não criam execuções duplicadas.

Os dois use cases são idempotentes: a transição de estado só acontece uma vez, a segunda passada
não encontra mais a reserva, e nenhum evento se repete. Por isso uma execução atrasada ou repetida
depois de falha não corrompe nada (docs/05, foco de integração 4).

### 4. O boot nunca espera o Redis

O worker nasce com `autorun: false` e o scheduler o liga no bootstrap, respeitando `JOBS_ENABLED`
(padrão ligado). Desligar permite separar instâncias que só atendem HTTP das que processam filas.
O registro dos schedulers roda em segundo plano e tenta de novo a cada 30 segundos se o Redis não
responder: a API sobe e atende requisição mesmo com o Redis fora, como já acontecia antes das filas.

### 5. Erro de conexão não derruba o processo

Evento `error` sem listener derruba o Node, e com o Redis fora fila e worker emitem um por tentativa
de reconexão. Fila e worker têm listener que registra uma linha por queda e uma por retorno.

A volta é detectada pelo `ready` do cliente Redis de cada um, porque o `ready` do worker do BullMQ
só dispara na criação. Ouvindo só ele, o aviso de retorno nunca saía e, pior, o estado de
indisponível ficava preso e uma segunda queda não era registrada. Isso foi encontrado e verificado
com a API rodando e o Redis derrubado e religado duas vezes.

### 6. Readiness com filas

`GET /health/ready` passou a checar `queues`: o cliente de cada fila precisa estar com status
`ready`. O ping ao Redis continua no indicador de Redis; aqui vale o estado que o cliente da fila
reporta, sem outra ida à rede.

## Consequências

- E2E-04 roda de ponta a ponta: o teste só adianta o prazo no banco e espera o job expirar a
  reserva, com o intervalo de 1 segundo no ambiente do Playwright.
- Notificação por email e WhatsApp entra como mais uma fila no catálogo, com o mesmo padrão de
  conexão, listener de erro e idempotência.
- Instância com `JOBS_ENABLED=false` não processa nem agenda nada; em produção, ao menos uma
  instância precisa ficar ligada.
