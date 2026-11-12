# Changelog de migrations manuais

O Prisma não expressa `EXCLUDE`, `CHECK` nem extensões estáveis no schema. Esses trechos vivem no
SQL das migrations em `prisma/migrations/`; este diretório guarda a referência canônica de cada um
e o porquê. Toda migration que recriar uma tabela afetada deve reaplicar o arquivo correspondente.

## 001_reservation_no_overlap.sql

Aplicado em: `prisma/migrations/20260915000000_init`.

Adiciona `EXCLUDE USING gist` na tabela `reservations` para impedir, no nível do
banco, que duas reservas ativas (PENDING/CONFIRMED) do mesmo espaço se sobreponham
no tempo. Necessário porque a aplicação sozinha (validação + lock Redis) não é
suficiente como garantia final sob concorrência real — ver RN-039/040 e
docs/01-domain-model.md §7.

Revisão 2026-09-15 ([ADR-0004](../../../../docs/adr/0004-convencoes-de-banco-e-prisma-7.md)):

- a versão original referenciava `space_id`/`start_at`, mas o schema não mapeava colunas para
  snake_case — a constraint falharia ao ser aplicada; o schema passou a usar `@map`;
- `tsrange` → `tstzrange(start_at, end_at, '[)')`, pois as colunas passaram a `timestamptz`;
  o intervalo semiaberto explícito garante que reservas encostadas não conflitem;
- `CHECK (end_at > start_at)` adicionado como defesa de banco da invariante do VO `DateRange`;
- `CREATE EXTENSION btree_gist` passou a ser feito aqui (em vez de `extensions` no schema, que é
  experimental no Prisma 7).

## 002_unique_nulls_not_distinct.sql

Aplicado em: `prisma/migrations/20260915000000_init`.

Recria dois índices únicos gerados pelo Prisma com `NULLS NOT DISTINCT` (PostgreSQL 15+). Sem
isso, o Postgres considera cada NULL diferente e aceitaria:

- duas unidades `"101"` sem bloco no mesmo condomínio (`units.block_id` nulo — RN-003 permite
  condomínio sem blocos, mas a unidade continua precisando ser identificável);
- duas roles globais de plataforma com o mesmo nome (`roles.condominium_id` nulo).

Validação só na aplicação não basta: requisições concorrentes criariam duplicatas. Os nomes dos
índices são mantidos para o Prisma continuar associando-os aos `@@unique` do schema.

## 20260929150000_add_condominium_timezone

Sem SQL manual: a coluna é gerada pelo Prisma. Registrada aqui pelo porquê. Horário de
funcionamento de espaço é hora local ("08:00"), e disponibilidade e reserva trabalham com instantes.
Sem o fuso do condomínio não há como converter um no outro, e assumir o fuso do servidor erraria o
horário em qualquer deploy fora de Brasília. Padrão `America/Sao_Paulo`, validado na aplicação
contra os fusos IANA (ADR-0013).

## 20260929220000_notification_source_key

Sem SQL manual. A distribuição de notificações roda em fila, e uma fila pode entregar o mesmo job
mais de uma vez (retry, reprocessamento). `source_key` identifica o evento de origem, e o índice
único `[user_id, source_key]` faz a segunda gravação do mesmo evento para o mesmo usuário ser
ignorada no banco, em vez de depender de o worker lembrar o que já fez (ADR-0017).

## 20260930090000_invitation_role

Sem SQL manual. O primeiro síndico de um condomínio novo e quem o síndico já quer convidar como
administrador não podem entrar como morador para depois ser promovidos: no condomínio novo não
existe ninguém para promover. `role_id` guarda o papel que o aceite concede, e nulo mantém o
comportamento anterior, o papel `morador` (ADR-0020).

## 20260930120000_platform_catalog

SQL manual: índice único parcial `subscriptions_one_open_per_tenant`, que o Prisma não expressa.
Uma assinatura aberta por tenant é o que dá sentido a "o plano do cliente"; a checagem de
aplicação responde cedo, e o índice barra duas criações simultâneas. `plans.name` ficou único para
o catálogo não ter dois planos com o mesmo nome. `updated_at` entra com default só para preencher
linhas existentes e o default sai em seguida, porque quem mantém a coluna é o Prisma (ADR-0021).

## 20260930150000_parking

Sem SQL manual além do default temporário de `updated_at`. `vehicles [unit_id, plate]` ficou único
porque cadastrar a mesma placa duas vezes na mesma unidade é sempre erro de digitação ou clique
repetido, e o índice barra também a corrida entre dois cadastros simultâneos. A mesma placa em
outra unidade continua permitida: carro compartilhado entre duas unidades existe. A vaga ganhou
`updated_at`, porque a unidade dela muda depois da criação, e índice por unidade (ADR-0022).

## 20261022120000_password_reset

`password_reset_tokens` guarda o pedido de recuperação de acesso por email: só o hash do token,
único para a busca pelo link, a validade e o momento do uso. Não tem `tenant_id` pelo mesmo motivo
de `refresh_tokens`: pertence ao usuário, que já é de um tenant, e nenhuma consulta parte do tenant.
O uso e o pedido novo preenchem `used_at` em vez de apagar a linha, para o histórico de pedidos
ficar consultável na investigação de abuso (ADR-0028).

## 20261023120000_administrador_acima_do_sindico

Só dados, sem mudança de schema. O papel padrão `administrador` de cada condomínio recebe todas as
permissões do condomínio, e o `sindico` padrão perde `role.manage` apenas onde já há administrador
ativo com usuário ativo, para nenhum condomínio ficar sem quem gere papéis (RN-065). Papel criado
pelo próprio condomínio não é tocado (ADR-0030).

## 20261023150000_communication_images

`communication_images` guarda as imagens anexadas ao comunicado, com o arquivo em base64 em `data`,
como foi decidido para o produto (ADR-0032). Os CHECK de tipo (JPEG, PNG ou WebP) e de tamanho (até
1 MB, e o base64 até o comprimento que 1 MB gera) repetem no banco o limite do domínio, para uma
gravação fora da API não guardar SVG nem arquivo maior. Sem `tenant_id`: a imagem pertence ao
comunicado, que já é do condomínio.

## 20261023180000_space_reservation_mode

`spaces.reservation_mode` separa a reserva em blocos (`FIXED`, com `reservation_duration`) da
reserva do dia inteiro (`FULL_PERIOD`, sem duração: cada faixa de funcionamento do dia é uma reserva
só). O espaço com duração de 1440 minutos, que era o "Dia inteiro" e só oferecia horário com a faixa
de 00:00 a 24:00, passa a `FULL_PERIOD`. O CHECK amarra modo e duração (ADR-0033). A grade e as
exceções continuam em texto `HH:MM`; o fim antes do início, que agora termina no dia seguinte, não
precisou de coluna nova.
