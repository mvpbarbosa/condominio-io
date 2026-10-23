# ADR-0017: Notificações no app

- Status: aceita
- Data: 2026-09-29
- Contexto: `docs/01-domain-model.md` (seção 6), `docs/04-api.md`, ADR-0010, ADR-0015, ADR-0016

## Contexto

Eventos relevantes podem gerar notificações (RN-056), e os eventos da reserva devem poder notificar
o solicitante (RN-057). Os eventos já existem (ADR-0010) e há filas BullMQ (ADR-0015). Faltava
decidir o canal do MVP, como distribuir sem travar a requisição que publicou o evento e como
garantir que retry não duplica notificação.

## Decisões

### 1. Canal do MVP é a notificação no app

A notificação é gravada para o usuário e lida por `GET /notifications`. Email e WhatsApp dependem
de um provedor que ainda não foi escolhido; a tabela `notification_deliveries` continua reservada
para isso e não recebe linha nenhuma até existir um envio de verdade. Gravar entrega fictícia daria
a impressão de algo enviado que não foi.

### 2. Quem recebe o quê

| Evento                                                     | Destinatários                                       |
| ---------------------------------------------------------- | --------------------------------------------------- |
| `communication.published`                                  | quem o público do comunicado alcança, menos o autor |
| `reservation.created` pendente                             | quem tem `reservation.approve` no condomínio        |
| `reservation.approved`, `rejected`, `cancelled`, `expired` | o solicitante da reserva                            |
| `people.request.created`                                   | quem tem `request.review` no condomínio             |
| `people.request.reviewed`                                  | quem abriu o pedido                                 |

Todo destinatário precisa ter membership ativa no condomínio: quem saiu não recebe mais nada dele.
O payload carrega só ids (`resourceId`, `condominiumId`), nunca dado pessoal (docs/06).

### 3. Distribuição por fila, sem segurar a requisição

O listener do evento só enfileira um job na fila `notifications` e não espera o Redis: o listener
roda dentro da requisição que publicou o evento, e esperar a fila seguraria a resposta. Verificado
com o Redis derrubado: a publicação de um comunicado respondeu em 23 ms, e a notificação chegou
depois que o Redis voltou, porque o ioredis guarda o comando e envia na reconexão. Ela só se perde
se o processo reiniciar durante a queda, que é o limite aceito até existir outbox (ADR-0010).

O worker resolve os destinatários no momento em que processa o job, lendo o estado atual dos outros
contextos; é aí que a lista de destinatários fica congelada (ADR-0016). O job tenta até 5 vezes com
backoff exponencial.

### 4. Idempotência no banco

`notifications.source_key` identifica o evento de origem (`<tipo>:<id do recurso>`), com índice
único `[user_id, source_key]`. A gravação usa `createMany` com `skipDuplicates`, então o retry do
job, um reprocessamento ou o mesmo evento enfileirado duas vezes não duplicam a notificação. O
`jobId` derivado da mesma chave ainda evita job repetido enquanto o primeiro existir na fila.

### 5. Notificação é do usuário

`GET /notifications` não usa `X-Condominium-Id`: a notificação pertence ao usuário, e o payload diz
de qual condomínio veio. Marcar notificação de outro usuário responde 404.

Abrir o recurso pela tela dele também lê a notificação: `POST /notifications/read-by-resource`
marca as do usuário cujo `source_key` é de qualquer tipo com aquele `resourceId`, pelo mesmo índice
único. A rota não confere se o recurso existe nem se o usuário o vê, porque só toca nas notificações
dele; quem chama com um id qualquer não lê nem muda nada de outra pessoa.

## Consequências

- Adicionar um provedor de email ou WhatsApp é um consumidor novo da notificação, com
  `notification_deliveries` registrando cada tentativa.
- Notificação de evento cujo recurso sumiu antes do job rodar é descartada sem erro.
- Cancelamento feito pelo próprio solicitante também gera notificação para ele; o evento não diz
  quem cancelou.
