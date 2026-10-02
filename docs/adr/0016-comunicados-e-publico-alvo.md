# ADR-0016: Comunicados e público-alvo

- Status: aceita
- Data: 2026-09-29
- Contexto: `docs/01-domain-model.md` (seções 1 e 2.7), `docs/04-api.md`, ADR-0012, ADR-0013

## Contexto

O condomínio publica comunicados (RN-054) para o condomínio inteiro, blocos, unidades ou usuários
específicos (RN-055). docs/01 define que "a audiência é parte do ato de publicar, não editável
isoladamente depois". Faltava decidir o que dá para mudar antes e depois de publicar, como saber
quem é alcançado e o que o morador enxerga.

## Decisões

### 1. Rascunho editável, publicado definitivo

O comunicado nasce rascunho e pode ser editado inteiro, título, corpo e público juntos. Publicar é
uma vez só; depois disso nada muda, e tentar publicar ou editar de novo responde 409
`COMMUNICATION_ALREADY_PUBLISHED`. Correção de comunicado publicado é um comunicado novo.

### 2. Público normalizado

Público vazio é recusado. Condomínio inteiro absorve os outros destinos, porque já inclui todos.
Destino repetido é removido. Bloco, unidade e usuário exigem `targetId`, e todo alvo precisa
pertencer ao condomínio do comunicado: bloco e unidade dele, usuário com membership ativa. Alvo de
fora responde 400 `AUDIENCE_TARGET_NOT_FOUND`.

### 3. Alcance pelo vínculo aberto

O alcance de um usuário é calculado na leitura: o condomínio, as unidades onde ele tem vínculo
aberto, os blocos dessas unidades e ele mesmo. Mudou de unidade, mudou o que enxerga, sem gravar
destinatário por comunicado. A resolução é um modelo de leitura sobre as tabelas de outros
contextos (`PrismaAudienceDirectory`), como a ocupação de reservas no ADR-0013; nenhuma regra
desses contextos é reimplementada.

### 4. Quem vê o quê

Ler exige só membership ativa (docs/04). Quem tem `communication.create` vê todos os comunicados,
inclusive rascunhos. Os demais veem só o publicado que os alcança; fora disso, o comunicado
responde 404, para não confirmar que o id existe.

### 5. Notificação fica no próximo PR

Publicar emite `communication.published`. Transformar isso em notificação para cada destinatário
fica com o módulo de notificações, que também consome os eventos de reserva e de pedido.

## Consequências

- A lista de destinatários de um comunicado é sempre a atual, não a do momento da publicação.
  Para notificar, o módulo de notificações congela os destinatários no momento em que processa o
  evento.
- Comunicado publicado com erro exige um novo comunicado; não há "editar publicado".
