# ADR-0010: Convites, eventos de domínio e fronteira transacional

- Status: aceita
- Data: 2026-09-29
- Contexto: `docs/01-domain-model.md`, `docs/04-api.md`, ADR-0007, ADR-0008, ADR-0009

## Contexto

O primeiro acesso de um morador acontece por convite: alguém com `identity.invite` cadastra a
pessoa, o convidado recebe um link, define a senha e entra. Esse fluxo escreve em quatro tabelas
(`people`, `users`, `invitations`, `condominium_memberships`), emite os primeiros eventos de
domínio do projeto (`InvitationSent`, `InvitationAccepted`) e é a primeira rota pública que
recebe um segredo pela URL. Faltavam três decisões: como garantir atomicidade, como publicar
evento sem acoplar módulos e como entregar o token.

## Decisões

### 1. Fronteira transacional explícita no use case

O port `TransactionRunner` (`shared/application/transaction-runner.ts`) recebe a operação e a
executa em uma transação. A implementação `PrismaTransactionRunner` delega para
`PrismaService.runInTransaction`, que guarda o cliente da transação em `AsyncLocalStorage`.

Os repositórios passaram a ler o cliente por `PrismaService.client()`: dentro de uma transação é
o cliente dela, fora é o próprio `PrismaClient`. Com isso o mesmo repositório serve os dois casos
sem receber `tx` por parâmetro, e um use case pode compor vários repositórios em uma escrita
atômica. `runInTransaction` aninhado reaproveita a transação corrente em vez de abrir outra.

Alternativas descartadas: passar o `tx` por todos os métodos de repositório (poluiria os ports com
detalhe de Prisma) e um Unit of Work completo com rastreamento de entidades sujas (complexidade sem
ganho no MVP, ver "Anti-overengineering").

### 2. Eventos publicados depois do commit, em barramento in-process

`DomainEventPublisher` é um port; a implementação usa `EventEmitter2` do `@nestjs/event-emitter`.
O use case chama `transaction.run(...)` e só depois `events.publishAll(aggregate.pullDomainEvents())`:
um rollback nunca pode ter emitido evento. Falha de consumidor é registrada em log e não propagada,
porque o fato já está commitado e desfazer a escrita por erro de consumidor seria pior.

Nome do evento leva o prefixo do módulo (`identity.invitation.sent`), para que a assinatura em
outros módulos não colida quando o projeto tiver mais produtores.

Consequência aceita: entrega em memória, sem retry nem garantia entre processos. Quando um
consumidor precisar de entrega garantida (notificação por email, por exemplo) entra o padrão
outbox com BullMQ, sem mudar os use cases: só a implementação do port muda.

### 3. O token do convite volta para quem convida

`POST /invitations` responde com o convite e o `token` em texto, uma única vez. O banco guarda
apenas o hash SHA-256 (o mesmo gerador opaco do refresh token, agora chamado
`RandomOpaqueTokenGenerator`). Quem convidou repassa o link pelo canal que quiser.

O envio automático por email ou WhatsApp depende do módulo de notificação e de um provedor ainda
não escolhido, que continua como pendência oficial. `GET /invitations` lista os pendentes sem o
token: a listagem não permite sequestrar um convite em aberto.

### 4. Aceite abre a sessão

`POST /invitations/:token/accept` recebe `{ password }`, ativa o usuário, cria o vínculo com o
papel `morador` do condomínio, consome o convite e responde com o mesmo par de tokens do login.
Evita um segundo passo de login logo depois de definir a senha.

Convite inválido e convite expirado respondem 400 com codes distintos (`INVITATION_INVALID`,
`INVITATION_EXPIRED`) e sem eco do token na mensagem. Convite vencido é gravado como `EXPIRED` em
vez de continuar `PENDING`. Validade padrão de 72 horas (`INVITATION_TTL_HOURS`).

### 5. Senha: só tamanho

O value object `Password` exige de 10 a 128 caracteres e recusa senha só de espaços. Não há regra
de composição (maiúscula, dígito, símbolo): comprimento é o fator que mais contribui para a
entropia, e regra de composição empurra o usuário para variações previsíveis. O hash continua
argon2id (ADR-0008). `Password` nunca serializa o valor (`toString`/`toJSON` devolvem `[REDACTED]`).

### 6. Segredo em path não vaza para log nem trace

O token do convite viaja na URL. O log de acesso já redige o segmento (`sanitizeUrl`), e agora o
mesmo critério vale para os traces: `SanitizingSpanExporter` envolve o exportador OTLP e redige
`http.target`, `http.url`, `url.path` e `url.full`, além de descartar `url.query`, em todo span
exportado. A sanitização ficou no exportador, e não em hook de instrumentação, porque cada
instrumentação (http, express, nestjs) grava o path por conta própria; verificado no Jaeger com o
token aparecendo zero vez.

## Consequências

- Use cases que escrevem em mais de uma tabela têm um lugar único para abrir transação.
- Consumidores de evento (auditoria, notificação) entram sem alterar quem publica.
- Enquanto o envio automático não existir, o convite depende de quem convidou repassar o link.
- Um consumidor que precisar de entrega garantida exige a troca do port por outbox.
