# ADR-0034: Excluir só a unidade sem histórico

- Status: aceita
- Data: 2026-11-12
- Contexto: RN-008, ADR-0012, ADR-0019, ADR-0022, ADR-0029, `docs/01-domain-model.md` (2.2)

## Contexto

O gerador de unidades (ADR-0029) cria centenas de unidades de uma vez, e um andar a mais ou um
bloco errado não tinha como sair: não existia exclusão de unidade. Ao mesmo tempo, a unidade é a
âncora do histórico do condomínio: vínculos de moradores, que nunca são apagados (`PersonUnit` com
`endDate`), reservas, veículos, vagas e o público dos comunicados apontam para ela.

## Decisão

1. **Exclusão de verdade, só sem histórico.** A unidade sai do banco quando nunca teve vínculo de
   morador (aberto ou encerrado), reserva (de qualquer situação) nem veículo, não tem vaga ligada
   agora e não está no público de nenhum comunicado, publicado ou rascunho. É o caso da unidade
   criada por engano.
2. **Em lote, com o motivo do que fica.** `POST /condominiums/:id/units/delete` recebe até 1000
   unidades, apaga as que podem sair e devolve as que ficaram com os motivos (`RESIDENTS`,
   `RESERVATIONS`, `VEHICLES`, `PARKING_SPACES`, `COMMUNICATIONS`). `DELETE
/condominiums/:id/units/:unitId` faz o mesmo para uma, e a que tem histórico responde 409
   `UNIT_IN_USE`. Unidade de outro condomínio responde 404 e nada sai.
3. **A vaga não é desligada sozinha.** Vaga é estrutura do módulo de garagem (ADR-0022): quem quer
   excluir a unidade volta a vaga para o condomínio antes, na mesma tela. Assim a exclusão não
   escreve em tabela de outro módulo.
4. **Concorrência.** A exclusão pega a trava da estrutura (ADR-0029), e a chave estrangeira é a
   garantia final: vínculo, vaga, veículo ou reserva criados entre a checagem e o `DELETE` fazem o
   banco recusar, e a resposta é 409 `UNIT_IN_USE`.
5. **Auditoria.** Cada unidade apagada gera `condominium.unit.deleted`, com identificação e bloco,
   registrado pela auditoria (ADR-0019), já que a linha deixa de existir.

## Alternativas consideradas

- **Desativar em vez de excluir:** o estado "inativa" existe na entidade, mas nenhum módulo o
  respeita; ligá-lo exigiria barrar vínculo, reserva, veículo e vaga em quatro módulos. Para a
  unidade criada por engano, apagar é o que resolve, e unidade com histórico raramente deixa de
  existir.
- **Apagar em cascata o que aponta para a unidade:** destruiria histórico que o domínio manda
  manter (RN-008, ADR-0012).

## Consequências

- Unidade com histórico continua sem saída; se surgir a necessidade (unidades fundidas, por
  exemplo), o caminho é desativar, com a regra nos quatro módulos.
- A tela de Estrutura ganhou o modo de excluir: marca unidades na grade, confirma no modal e mostra
  quantas saíram e quais ficaram, com o motivo.
