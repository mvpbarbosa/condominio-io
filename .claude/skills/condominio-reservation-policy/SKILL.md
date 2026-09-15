---
name: condominio-reservation-policy
description: Use whenever adding or changing a reservation-related rule for Condomín.io — capacity, guest limit, advance notice, duration, cancellation, reservation-per-period limits, approval, or debt-blocking. Keeps these rules as configurable Policies/Specifications instead of hardcoded conditionals.
---

# Regra de reserva como Policy/Specification (não hardcode)

Condomín.io trata toda regra de disponibilidade/capacidade de reserva como
**configuração por espaço/condomínio**, nunca como constante no código. Este skill
existe porque é o erro mais fácil de cometer: escrever `if (guestCount > 20)` direto
no Use Case.

## Onde cada tipo de regra vive

| Regra                             | Policy/Specification                                          | Campo de configuração (Space)                                    |
| --------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------- |
| Capacidade / limite de convidados | `SpaceCapacityPolicy`                                         | `capacity`, `guestLimit`                                         |
| Antecedência mínima/máxima        | `ReservationAdvancePolicy`                                    | `minimumAdvance`, `maximumAdvance`                               |
| Duração da reserva                | `ReservationDurationPolicy`                                   | `reservationDuration`                                            |
| Limite de reservas por período    | `ReservationLimitPolicy`                                      | `reservationLimit`                                               |
| Cancelamento                      | `ReservationCancellationPolicy`                               | `cancellationPolicy` (jsonb)                                     |
| Aprovação automática vs manual    | `ApprovalPolicy`                                              | `approvalRequired`                                               |
| Bloqueio por inadimplência        | `DebtReservationPolicy`                                       | fora do Space — consulta módulo futuro, default "sempre permite" |
| Espaço aberto no horário pedido   | `SpaceIsOpenAtSpecification`                                  | `SpaceSchedule` + `SpaceScheduleException` + `SpaceBlock`        |
| Sem conflito com outra reserva    | `NoConflictingReservationSpecification` + constraint Postgres | —                                                                |

## Passo a passo para adicionar/alterar uma regra

1. Verifique se a regra já existe como Policy/Specification (tabela acima). Se sim,
   altere-a ali — nunca duplique a checagem em outro lugar (Controller, DTO, frontend
   como única fonte de verdade).
2. Se é uma regra nova, decida: é **configurável por condomínio/espaço** (vira campo
   em `Space`/`Condominium.settings` + nova Policy) ou é uma **invariante fixa do
   domínio** (ex. "reserva não pode ter data no passado")? Documente a decisão em
   `docs/01-domain-model.md` §4/5.
3. Implemente a Policy como classe/função pura em `domain/policies/`, recebendo o
   `Space`/`Reservation` e os dados necessários, retornando aceitação ou um erro de
   domínio com `code` estável.
4. `DebtReservationPolicy` especificamente: nunca acople `Reservation` diretamente a
   um módulo financeiro. A policy é uma interface; a implementação default (MVP)
   sempre permite.
5. Escreva testes unitários cobrindo: regra respeitada, regra violada no limite exato
   (off-by-one), e regra desabilitada/não configurada (comportamento default).
6. Se a regra afeta o fluxo de expiração/concorrência, revise também
   `apps/api/prisma/migrations_manual/001_reservation_no_overlap.sql` — a policy de aplicação
   nunca substitui a constraint do banco como fonte final de verdade.
