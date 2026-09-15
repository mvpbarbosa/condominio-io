---
name: condominio-e2e-playwright
description: Use whenever writing or updating a Playwright E2E test for Condomín.io, or adding a new end-to-end flow (onboarding, reservation, approval, expiration, permissions, multi-tenancy). Ensures shared fixtures are reused instead of duplicated setup.
---

# Escrever um teste E2E (Playwright) no Condomín.io

## Fixtures compartilhadas — sempre reutilizar, nunca duplicar setup

`authenticatedUser`, `residentUser`, `adminUser`, `condominium`, `unit`, `space`,
`reservation` — definidas centralmente (ex. `apps/api/test/e2e/fixtures.ts`). Cada fixture cria
e limpa seu próprio dado via API/seed. Se um teste precisa de uma variação
(ex. "resident sem vínculo ativo"), estenda a fixture existente em vez de montar setup
manual dentro do `test()`.

## Os 6 fluxos oficiais (ver docs/05-testing-strategy.md)

| ID     | Fluxo         | Pontos que o teste TEM que verificar                                                                                                                                   |
| ------ | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E2E-01 | Onboarding    | convite chega, aceite funciona, senha é definida, cadastro completo leva ao dashboard                                                                                  |
| E2E-02 | Reserva       | escolher espaço/data/horário respeita disponibilidade real (schedule/exceptions/blocks), convidados e veículo visitante são salvos, reserva aparece com status correto |
| E2E-03 | Aprovação     | reserva nasce `PENDING` quando `approvalRequired=true`, admin aprova, status vira `CONFIRMED`, morador é notificado                                                    |
| E2E-04 | Expiração     | reserva `PENDING` expira após o job rodar, status vira `EXPIRED`, horário fica disponível de novo para outra reserva                                                   |
| E2E-05 | Permissões    | morador tenta aprovar reserva → bloqueado; admin consegue                                                                                                              |
| E2E-06 | Multi-tenancy | usuário do Tenant A tenta acessar recurso (por ID direto na URL/API) do Tenant B → `DENIED`, nunca vaza dado                                                           |

## Ao escrever um teste novo

1. Identifique qual dos 6 fluxos ele estende, ou se é um fluxo novo — se novo,
   adicione-o à tabela em `docs/05-testing-strategy.md` no mesmo PR.
2. Use `data-testid` estável nos componentes React em vez de seletor por texto
   visível (texto muda com i18n/copy, `data-testid` não).
3. Nunca dependa de estado deixado por outro teste — cada teste é independente e
   paralelizável.
4. Para os fluxos de reserva/expiração, prefira controlar o tempo via mock/job
   trigger explícito em vez de `page.waitForTimeout` — testes que dependem de
   `sleep` real são lentos e instáveis.
5. Para E2E-06 (multi-tenancy), o teste deve tentar tanto via UI quanto via chamada
   direta de API com o token do Tenant A contra um recurso do Tenant B.
