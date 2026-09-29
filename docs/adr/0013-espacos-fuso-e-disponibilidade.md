# ADR-0013: Espaços, fuso do condomínio e disponibilidade

- Status: aceita
- Data: 2026-09-29
- Contexto: `docs/01-domain-model.md` (seções 2.5, 4 e 5), `docs/04-api.md`, ADR-0004, ADR-0012

## Contexto

Espaço reservável tem regras configuráveis (RN-033), horário por dia da semana (RN-034), exceções
por data (RN-035) e bloqueios (RN-036). O horário é dito em hora local ("sábado das 10h às 22h"),
mas reserva, bloqueio e a constraint de exclusão trabalham com instantes (`timestamptz`). Faltava
saber em que fuso interpretar a hora local, como montar a disponibilidade e onde ficam as regras de
antecedência.

## Decisões

### 1. O condomínio tem fuso próprio

Nova coluna `condominiums.timezone`, fuso IANA com padrão `America/Sao_Paulo`, validado pelo value
object `TimeZone` com o próprio `Intl`. Coluna em vez de chave em `settings` porque é tipada,
obrigatória e usada por mais de um módulo.

O fuso chega aos use cases pelo contexto de autorização: `CondominiumAccess.timezone` sai da mesma
consulta que já valida a membership, sem ida extra ao banco. Quem calcula "hoje" ou hora local usa
esse valor, nunca o fuso do servidor.

Isso resolve a limitação registrada no ADR-0012: a data padrão de vínculo com unidade passou a ser o
"hoje" do fuso do condomínio.

### 2. Conversão de hora local sem dependência nova

`shared/domain/local-time.ts` converte data e hora local em instante com `Intl.DateTimeFormat`,
lendo o offset duas vezes para acertar a virada de horário de verão. O Brasil não tem horário de
verão hoje, mas o fuso é configurável, e o teste cobre Nova York na troca de offset. Descartei
`luxon` e `date-fns-tz`: a necessidade cabe em poucas funções testadas.

### 3. Aggregate com grade, exceções e bloqueios

`Space` é a raiz de `SpaceSchedule`, `SpaceScheduleException` e `SpaceBlock` (docs/01). A grade
semanal é substituída inteira, para nunca existir estado intermediário com faixas sobrepostas.
Exceção é uma por data e sobrescreve o dia inteiro: fecha ou define o horário daquele dia. Faixa de
horário vai até `24:00` e não atravessa a meia-noite, porque o horário é por dia da semana.

O repositório carrega exceções a partir de ontem e bloqueios que ainda não terminaram, que é o que
as regras usam. Bloqueio antigo continua no banco como histórico.

### 4. Regras do espaço validadas em conjunto

`SpaceRules` valida a combinação: capacidade positiva, limite de convidados não maior que a
capacidade, duração entre 15 minutos e 24 horas, antecedência máxima não menor que a mínima. Taxa é
texto decimal (cobrança é externa, RN-047). Tipo do espaço é texto livre (RN-032): o domínio não
conhece a lista de categorias.

### 5. Disponibilidade é leitura de apoio

`GET /spaces/:id/availability?date=` devolve três camadas: `openWindows` (horário do dia sem
bloqueios), `freeWindows` (sem as reservas `PENDING` e `CONFIRMED`) e `slots` (horários do tamanho
da reserva que cabem nas janelas livres e respeitam a antecedência). A garantia contra conflito
continua na reserva: policy de aplicação e constraint de exclusão no banco (docs/01 seção 7).

A antecedência (`isWithinAdvance`) fica no domínio do espaço porque depende só das regras dele, e
o módulo de reservas reaproveita a mesma função na policy.

### 6. Bloqueio não passa por cima de reserva ativa

Bloquear um período com reserva ativa responde 409 `SPACE_BLOCK_CONFLICT`. Deixar os dois de pé
criaria reserva confirmada num horário fechado. O bloqueio espera as reservas serem canceladas.

## Consequências

- Condomínio fora de Brasília funciona configurando o fuso, sem código novo.
- A reserva recebe pronto o `isOpenFor` (SpaceIsOpenAtSpecification) e a antecedência.
- Enquanto o módulo de reservas não existe, a ocupação lê a tabela `reservations` direto; quando ele
  entrar, a leitura continua a mesma, porque os estados ativos são os da constraint.
