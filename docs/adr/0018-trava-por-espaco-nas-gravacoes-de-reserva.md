# ADR-0018: Trava por espaço nas gravações de reserva

- Status: aceita
- Data: 2026-09-29
- Contexto: `docs/01-domain-model.md` (seção 7), `docs/05-testing-strategy.md`, ADR-0014

## Contexto

O ADR-0014 (seção 5) garante a regra de conflito em duas camadas: a checagem de aplicação responde
cedo e a constraint `reservations_no_overlap` é a fonte final, com o 23P01 traduzido para 409
`RESERVATION_CONFLICT`.

No CI, o teste de integração que cria duas reservas simultâneas do mesmo horário falhou uma vez: a
perdedora recebeu `P2034` (SQLSTATE 40P01, deadlock) em vez do conflito. O Postgres checa a
constraint de exclusão depois de inserir no índice. Quando duas transações inserem ao mesmo tempo,
cada uma encontra a linha ainda não commitada da outra e espera por ela. O detector de deadlock
aborta uma das duas depois de `deadlock_timeout` (1 segundo por padrão).

O caso foi reproduzido localmente: com 1.500 horários disputados por 4 gravações cada, entre 3 e 9
das 4.500 perdedoras saíram com deadlock. Para o usuário, isso é um 500 depois de 1 segundo de
espera, quando a resposta certa é 409.

## Decisão

`PrismaReservationRepository.save` abre a transação com
`pg_advisory_xact_lock(hashtextextended('reservation:space:<spaceId>', 0))`. Gravações do mesmo
espaço entram em fila, e a trava é solta no commit ou no rollback. Na mesma medição, as 4.500
perdedoras receberam conflito, sem nenhum deadlock.

A trava só ordena as gravações e não decide nada: o conflito continua vindo da constraint (23P01),
que segue como fonte final. Sem a trava, a regra continua garantida, e só a resposta da corrida
exata piora.

Toda gravação em `reservations` passa por `save`. Um caminho novo de escrita pega a mesma trava. Uma
transação que grave reservas de mais de um espaço (não existe hoje) trava os espaços em ordem
estável de id, para não criar deadlock entre as travas.

## Alternativas consideradas

- **Repetir a transação no deadlock**: testada e descartada. Ainda saíram 9 deadlocks em 4.500,
  porque a repetição encontra a mesma parceira, que acabou de acordar e refaz a checagem, e cada
  rodada custa o `deadlock_timeout`.
- **Traduzir deadlock em conflito**: presume o resultado. Se a outra transação falhar por outro
  motivo, o horário ficaria livre e o usuário receberia um conflito que não existe.
- **Travar a linha do espaço (`SELECT ... FOR UPDATE`)**: disputa com a edição do espaço e com a
  checagem de chave estrangeira das reservas. A trava consultiva não toca em nenhuma tabela.
- **Isolamento `SERIALIZABLE`**: troca o deadlock por falha de serialização (40001), que também pede
  repetição.

## Consequências

- Gravações do mesmo espaço são sequenciais. Cada uma leva poucos milissegundos, o que é
  desprezível no volume de reservas de um condomínio. Espaços diferentes não se esperam.
- O teste de integração confere, por `pg_locks`, que a gravação espera a trava do espaço, e falha
  sem ela. O teste das duas reservas simultâneas continua valendo.
