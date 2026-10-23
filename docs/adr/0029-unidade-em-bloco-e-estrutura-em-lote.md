# ADR-0029: Unidade sempre em bloco quando há blocos, e estrutura criada em lote

- Status: aceita
- Data: 2026-10-23
- Contexto: ADR-0004, ADR-0011, ADR-0018, `docs/01-domain-model.md` (2.2), `docs/04-api.md`
  (Condomínio / Estrutura)

## Contexto

Bloco era opcional e independente da unidade: um condomínio podia ter blocos e, ao mesmo tempo,
unidades sem bloco, inclusive as criadas antes do primeiro bloco. Na prática isso deixava a
estrutura pela metade (comunicado por bloco não alcançava essas unidades, e a mesma identificação
aparecia "sem bloco" e dentro de um bloco). Além disso, montar um prédio de 15 andares com 4
unidades por andar exigia 60 cadastros, um por um, e repetir em cada torre.

## Decisão

1. **Condomínio com bloco não tem unidade sem bloco.** Bloco continua opcional para o condomínio:
   sem nenhum bloco, as unidades são criadas direto. A partir do primeiro bloco, criar unidade
   sem bloco responde 422 `UNIT_BLOCK_REQUIRED`.
2. **O primeiro bloco recebe as unidades que já existiam.** Criar o primeiro bloco passa para ele,
   na mesma transação, todas as unidades sem bloco do condomínio, e a resposta diz quantas
   (`adoptedUnits`). Como as unidades sem bloco já não repetem identificador entre si (ADR-0004),
   a mudança nunca colide. A tela avisa antes de criar, e cada unidade pode mudar de bloco depois.
3. **Mudar de bloco mantém a unidade.** `PATCH /condominiums/:id/units/:unitId` com `{ blockId }`
   troca só o bloco: o id não muda, então moradores, vagas, veículos e reservas continuam ligados.
   Identificação já usada no bloco de destino responde 409 `UNIT_IDENTIFIER_TAKEN`.
4. **Estrutura em lote.** `POST /condominiums/:id/units/bulk` recebe `identifiers` e `blockIds` e
   cria a mesma lista em cada bloco, numa transação só, até 1000 unidades por vez. A unidade que
   já existe no bloco é pulada e volta em `skipped`, para dar para completar um bloco começado ou
   copiar o padrão de um bloco para outro sem erro no meio. O padrão de numeração (andar e posição,
   sequência com prefixo, cópia de outro bloco) é da tela; a API recebe só a lista final.
5. **Trava da estrutura.** Criar bloco, criar unidade (uma ou em lote) e mudar de bloco pegam
   `UnitRepository.lockStructure`, trava de transação do Postgres por condomínio, como a de reserva
   do ADR-0018. Sem ela, uma unidade sem bloco criada no mesmo instante do primeiro bloco poderia
   passar pela checagem antes de ele existir e ficar de fora da adoção.

## Alternativas consideradas

- **Recusar o primeiro bloco enquanto houver unidade sem bloco:** obriga a criar o bloco e mover
  uma por uma, sem ter para onde mover antes do bloco existir.
- **Constraint no banco (trigger) para a regra:** a regra depende de contar blocos do condomínio
  a cada escrita de unidade; a trava resolve a corrida com menos código, e toda escrita de
  estrutura já passa pelos use cases.
- **Gerar o padrão na API (andares x unidades):** prende a numeração a um formato. Com a lista
  pronta vinda da tela, casas, lojas e numerações próprias usam a mesma rota.

## Consequências

- Unidades sem bloco que já existiam em condomínio com blocos (dados anteriores a esta decisão)
  continuam válidas; a tela de Estrutura mostra o aviso e a troca de bloco para corrigir.
- Os E2E usam um bloco fixo no condomínio de teste (`E2E_BLOCK_NAME`), e toda unidade criada nos
  testes informa o bloco.
- Quem cria unidade em código novo passa o bloco quando o condomínio tem blocos; o use case recusa
  o contrário.
