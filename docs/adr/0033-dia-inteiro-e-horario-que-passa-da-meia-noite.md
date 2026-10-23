# ADR-0033: Reserva do dia inteiro e horário que passa da meia-noite

- Status: aceita
- Data: 2026-10-23
- Contexto: RN-034, ADR-0013, ADR-0014, ADR-0018, `docs/01-domain-model.md` (2.5 e 5),
  `docs/04-api.md` (Espaços)

## Contexto

A reserva ocupava um bloco da grade de duração fixa, e a faixa de funcionamento não atravessava a
meia-noite. Dois usos comuns ficavam de fora. O salão de festas é reservado pelo dia, ou pela noite,
e não em blocos: "Dia inteiro" era a duração de 1440 minutos, que só oferecia horário quando a
faixa ia de 00:00 a 24:00, e ainda pedia horário de funcionamento. E a festa de sábado vai até a
madrugada de domingo: sábado do meio-dia às 2h não cabia num dia só. Além disso, escolher a duração
deixava sobra no fim do dia (das 10h às 21h em blocos de 4h, a última hora ficava sem horário).

## Decisão

1. **Modo de reserva do espaço** (`reservationMode`):
   - `FIXED`, o padrão: blocos de `reservationDuration` a partir da abertura, como antes.
   - `FULL_PERIOD`: cada faixa de funcionamento do dia é uma reserva só, da duração que a faixa
     tiver; `reservationDuration` não existe nesse modo. A ReservationDurationPolicy não se aplica, e
     quem confere o período é a grade (`Space.offersSlot`), que exige a faixa exata.
2. **Faixa que passa da meia-noite.** Na grade e nas exceções, fim antes do início termina no dia
   seguinte (`12:00` às `02:00` é sábado do meio-dia às 2h de domingo); fim igual ao início é
   recusado, e `24:00` (ou `00:00` no fim) é a meia-noite do próprio dia. A faixa pertence ao dia da
   semana em que começa: os horários depois da meia-noite aparecem na disponibilidade do dia de
   início, e um período que começa de madrugada é procurado também na grade do dia anterior.
3. **Sobreposição entre dias.** A faixa que passa da meia-noite não pode encostar na faixa do dia
   seguinte, e a de sábado conta contra a de domingo. A grade continua substituída inteira.
4. **Migração.** O espaço com duração de 1440 minutos vira `FULL_PERIOD` sem duração, que é o que
   "Dia inteiro" queria dizer; o banco amarra modo e duração por CHECK.
5. **Tela.** "Dia inteiro" na duração é o modo `FULL_PERIOD`: o dia aberto vai de 00:00 a 24:00 sem
   pedir horário, e "Horário próprio" define início e fim, com o aviso de que termina no dia
   seguinte. Em blocos, trocar a duração ajusta o fechamento de cada dia aberto a um número inteiro
   de horários, e a tela mostra os horários que o dia vai oferecer.

## Alternativas consideradas

- **Manter 1440 como "dia inteiro":** número mágico com dois sentidos e que não serve para a noite
  de sábado, que não tem 24 horas.
- **Duração livre escolhida por quem reserva (de X até Y):** muda a natureza da grade e reabre a
  sobreposição parcial entre reservas que a grade fixa evita (ADR-0014).
- **Faixa com data de fim explícita:** a grade é por dia da semana; o fim antes do início já diz que
  é o dia seguinte, sem um campo a mais.

## Consequências

- Exceção de um dia não corta a madrugada da faixa do dia anterior; se as duas se sobrepuserem, a
  constraint de exclusão de reservas (ADR-0018) continua impedindo duas reservas no mesmo instante.
- A disponibilidade responde `reservationMode` e só traz `reservationDurationMinutes` em `FIXED`.
- Cliente da API que não informa o modo continua reservando em blocos.
