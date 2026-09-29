# ADR-0012: Pessoas, vínculos com unidade e pedidos de alteração

- Status: aceita
- Data: 2026-09-29
- Contexto: `docs/01-domain-model.md` (seções 2.3, 4 e 5), `docs/04-api.md`, ADR-0010, ADR-0011

## Contexto

O módulo de pessoas liga `Person` (do identity) a `Unit` (do condomínio) e dá ao morador um canal
de autoatendimento para pedir mudança nos próprios dados. Três pontos precisavam de decisão: onde
mora a RN-008, como o módulo acessa entidades que pertencem a outros contextos e o que acontece
quando um pedido é aprovado.

## Decisões

### 1. RN-008 é policy de domínio, com ocupação separada de propriedade

`assertPersonUnitConcurrency` roda antes de todo vínculo novo. A regra original diz que a pessoa
"não pode morar em mais de uma unidade simultaneamente" (RN-008) e que "proprietário pode não ser
morador" (RN-010). Por isso ocupação é `RESIDENT`, `TENANT` ou `DEPENDENT`, porque locatário e
dependente também moram na unidade, e `OWNER` não é ocupação: alguém pode ser proprietário de
várias unidades, e também proprietário de uma e morador de outra. O resumo de docs/01 citava só
`RESIDENT` e foi corrigido para a formulação da fonte. Repetir o mesmo vínculo ativo com a mesma
unidade responde 409 `PERSON_UNIT_DUPLICATED`.

A regra não é constraint de banco porque depende do tipo de vínculo e do período, como docs/01 já
previa. A validação usa o histórico inteiro da pessoa e a data de início do vínculo novo: quem
encerra a moradia em 31/10 pode começar outra em 01/11.

### 2. Histórico nunca é apagado

Encerrar um vínculo é preencher `endDate`. Vínculo aberto é o que não tem `endDate`; a listagem
padrão mostra só os abertos, e `includeEnded=true` devolve o histórico. As datas de vínculo são
data sem hora (coluna `date`) e trafegam como `YYYY-MM-DD`.

### 3. Pessoa e unidade entram por diretórios, não por import direto

O contexto declara `PersonDirectory` e `UnitDirectory`, e os adaptadores de infraestrutura
(`IdentityPersonDirectory`, `CondominiumUnitDirectory`) usam os repositórios exportados pelos
módulos donos, seguindo o padrão do ADR-0011. O CPF chega em texto só até o adaptador: o hash com
segredo continua saindo do `CpfHasher` do identity, e o cadastro reaproveita a pessoa do mesmo CPF
no tenant (RN-007) em vez de duplicá-la.

### 4. Escopo da listagem de moradores

Quem tem `resident.create` (síndico e administrador nos papéis padrão) vê o condomínio inteiro. Os
demais, com `resident.read`, veem apenas as unidades onde têm vínculo aberto, mesmo que peçam outra
unidade pelo filtro: a restrição é aplicada no servidor e o filtro do cliente só estreita o
resultado.

### 5. Pedido aprovado é pedido aplicado

Morador não edita o próprio cadastro direto (RN-019); a alteração é pedida e analisada por usuário
autorizado (RN-020). `RESIDENT_UPDATE` é o único tipo do MVP e aceita `fullName` e `phone`, validados já na abertura
para o revisor nunca aprovar algo inaplicável. Aprovar grava o status e aplica a mudança na pessoa
de quem pediu dentro da mesma transação: se a aplicação falhar, o pedido continua `PENDING`.
Pedido de veículo e demais tipos entram com os módulos deles. Abrir e listar pedidos exige só
membership ativa (autoatendimento); morador vê os próprios pedidos e quem tem `request.review` vê
todos.

### 6. Eventos

`PersonUnitLinked`, `PersonUnitUnlinked`, `RequestCreated` e `RequestReviewed` são publicados
depois do commit, com prefixo `people.` (ADR-0010), e carregam só ids e status. Os consumidores
(auditoria e notificação) entram nos módulos deles.

## Consequências

- Mudança de unidade é explícita: encerrar o vínculo antigo e criar o novo, com as duas datas no
  histórico.
- O "hoje" das datas de vínculo é calculado em UTC. Quando o módulo de espaços trouxer o fuso do
  condomínio (necessário para horário de funcionamento), o padrão de data passa a usar esse fuso;
  até lá, um vínculo criado depois das 21h de Brasília nasce com a data do dia seguinte.
- Um tipo de pedido novo exige declarar payload, validação na abertura e a aplicação na aprovação.
