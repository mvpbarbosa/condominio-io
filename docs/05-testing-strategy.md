# Condomín.io — Documento 06: Testing Strategy

## Pirâmide

- **Unit (Vitest)** — Entities, Value Objects, Policies, Specifications, Use Cases
  (com repositories mockados), Domain Services.
- **Integration (Vitest + Postgres real via Docker)** — Repositories, transactions,
  constraints (inclui a EXCLUDE de reserva), tenant isolation.
- **E2E (Playwright)** — fluxos completos ponta-a-ponta.

## Convenções de arquivo

| Camada      | Local                               | Padrão          | Comando                    |
| ----------- | ----------------------------------- | --------------- | -------------------------- |
| Unit        | ao lado do código em `apps/api/src` | `*.spec.ts`     | `npm run test:unit`        |
| Integration | `apps/api/test/integration`         | `*.int-spec.ts` | `npm run test:integration` |
| E2E         | `apps/api/test/e2e`                 | `*.e2e.ts`      | `npm run test:e2e`         |
| Unit (web)  | `apps/web/test/unit`                | `*.spec.ts(x)`  | `npm run test:unit`        |
| E2E (web)   | `apps/web/test/e2e`                 | `*.e2e.ts`      | `npm run test:e2e`         |
| Manual      | `apps/web/test/manual`              | `*.manual.ts`   | `npm run manual`           |

- Vitest usa `unplugin-swc` para manter `emitDecoratorMetadata` (DI do NestJS em testes).
- O Playwright builda a API e sobe `node dist/main.js` na porta 3100; os E2E da API usam o fixture
  `request` (sem browser). Os do frontend sobem a API na 3110 e o Next na 3120 e dirigem um Chromium,
  com o mesmo seed (ADR-0023).
- No web, `masks.spec.tsx` cobre máscaras, dígito verificador e o cursor de quem corrige no meio do
  campo, e `feedback.spec.tsx` os avisos de sucesso e os estados de carregando, falhou e vazio;
  `session-proxy.spec.ts` confere que API fora do ar responde 503 sem derrubar a sessão (ADR-0026)
  e os limites do proxy, e `csp.spec.ts` o nonce novo a cada página (ADR-0027).
- O roteiro do manual do usuário (`apps/web/test/manual`) roda na pilha do E2E web e grava as
  capturas e os GIFs de `docs/manual`. Ele conta um condomínio do zero, apaga o cliente da geração
  anterior no preparo e não roda nos hooks nem no CI: só quando uma tela do manual muda.
- Onde cada camada roda localmente: `pre-commit` (unit + build) e `pre-push` (integration + E2E)
  — ver [ADR-0002](adr/0002-estrategia-de-testes-e-hooks.md) e `docs/08-engineering-workflow.md`.

## Unit — exemplo de cobertura obrigatória (CreateReservationUseCase)

```
✓ cria reserva
✓ rejeita espaço inexistente
✓ rejeita espaço inativo
✓ rejeita conflito de horário
✓ respeita capacidade
✓ respeita limite de convidados
✓ respeita antecedência mínima/máxima
✓ respeita duração configurada
✓ respeita limite de reservas por período
✓ respeita permissão do usuário
✓ respeita inadimplência quando policy habilitada
✓ cria PENDING quando approvalRequired=true
✓ cria CONFIRMED quando approvalRequired=false
✓ publica ReservationCreated
```

Mesmo padrão (regras positivas + negativas + evento) para todo Use Case de escrita.

## Integration — focos obrigatórios

1. **Multi-tenancy**: usuário do Tenant A nunca lê/escreve recurso do Tenant B, mesmo
   com ID válido (teste de IDOR).
2. **Concorrência**: duas requisições concorrentes tentando confirmar reservas
   sobrepostas — apenas uma pode ter sucesso; a outra recebe `RESERVATION_CONFLICT`
   vindo da constraint do banco, não de lock de aplicação. Coberto em
   `reservation-repositories.int-spec.ts`, com a checagem de aplicação desligada para forçar a
   corrida até o banco. A trava por espaço (ADR-0018) só põe as gravações em fila, e o mesmo arquivo
   confere por `pg_locks` que a gravação espera por ela, porque o deadlock que ela evita é raro
   demais para um teste determinístico.
3. **Transações**: falha ao inserir `ReservationGuest` deve fazer rollback da
   `Reservation` inteira (nada parcialmente persistido). O mesmo vale para o convite: pessoa,
   acesso e convite são escritos por `TransactionRunner` e uma falha no meio não deixa nada
   persistido (`identity-invitations.int-spec.ts`).
4. **Idempotência do job de expiração**: rodar `ExpireReservationUseCase` duas vezes
   sobre a mesma reserva não duplica eventos nem corrompe o estado. Coberto em unitário e
   integração para expiração e conclusão; o E2E-04 roda o job de verdade pelo BullMQ.

## E2E (Playwright) — fluxos oficiais

| ID     | Fluxo                                                                                                                                                                                                                                        |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E2E-01 | Onboarding completo (cadastro → convite → aceite → senha → dashboard)                                                                                                                                                                        |
| E2E-02 | Reserva (login morador → espaço → data/horário → convidados → veículo → confirmar)                                                                                                                                                           |
| E2E-03 | Aprovação (reserva PENDING → admin aprova → CONFIRMED)                                                                                                                                                                                       |
| E2E-04 | Expiração (reserva PENDING → job → EXPIRED → horário liberado)                                                                                                                                                                               |
| E2E-05 | Permissões (morador não pode aprovar; admin pode)                                                                                                                                                                                            |
| E2E-06 | Multi-tenancy (usuário do Tenant A tenta acessar recurso do Tenant B → DENIED)                                                                                                                                                               |
| E2E-07 | Sessão (login → /me → refresh com rotação → reuso recusado → logout)                                                                                                                                                                         |
| E2E-08 | Papéis (síndico administra papéis; morador é bloqueado; header e tenant validados)                                                                                                                                                           |
| E2E-09 | Estrutura (plataforma cria condomínio com papéis padrão; síndico cria bloco e unidade; morador só lê)                                                                                                                                        |
| E2E-10 | Pessoas (cadastro, RN-008, encerramento com histórico, escopo por unidade, pedido aprovado e aplicado)                                                                                                                                       |
| E2E-11 | Espaços (grade, bloqueio, exceção, disponibilidade no fuso do condomínio, conflito com reserva, limite e taxa tirados com null)                                                                                                              |
| E2E-12 | Comunicados (rascunho invisível, público por unidade e condomínio, destino externo recusado)                                                                                                                                                 |
| E2E-13 | Notificações (comunicado e aprovação de reserva chegam pela fila; leitura e escopo por usuário)                                                                                                                                              |
| E2E-14 | Auditoria (aprovação com ator e o mesmo x-request-id; expiração pelo job sem ator; permissão com antes e depois; morador sem acesso)                                                                                                         |
| E2E-15 | Membros (convite com papel; quem não tem role.manage não atribui papel; troca de papéis, suspensão e reativação com perda e volta do acesso; único síndico protegido pelo RN-065)                                                            |
| E2E-16 | Plataforma (plano, tenant, assinatura e condomínio; convite do primeiro síndico que entra administrando; suspensão corta login, refresh e rotas, e reativação devolve; assinatura segue a cobrança externa; casa da administração protegida) |
| E2E-17 | Garagem (vaga criada, ligada e devolvida pelo síndico, morador só lê; morador cadastra, lista e remove o veículo da própria unidade, com auditoria; unidade sem vínculo recusada, síndico gere todas)                                        |
| E2E-18 | Recuperação de acesso (convite chega por email; link do email cria a senha nova e derruba as sessões; uso único; pedido novo invalida o anterior; email sem conta não revela nada)                                                           |

E2E-02 a E2E-06 estão em `apps/api/test/e2e/reservations.e2e.ts`. O E2E-04 adianta o prazo da pendente
no banco e espera o job agendado no BullMQ expirá-la; no Playwright o job roda a cada 1 segundo.

E2E-01 está coberto em `apps/api/test/e2e/invitations.e2e.ts` na parte de identidade (convite →
aceite → senha → sessão → vínculo como morador) e em `saas-platform.e2e.ts` no cadastro feito pela
plataforma (tenant, condomínio e convite do primeiro síndico). A etapa de painel está em
`apps/web/test/e2e/session.e2e.ts`: login e primeiro acesso pelo navegador até o painel. E2E-02,
E2E-03 e o cancelamento também rodam pela tela em `apps/web/test/e2e/reservations.e2e.ts`: o morador
escolhe espaço, data, horário livre e unidade, o síndico aprova na fila, e o morador cancela. Em
`apps/web/test/e2e/community.e2e.ts`, o síndico publica um comunicado pela tela, a notificação chega
ao morador pela fila e abre o comunicado, e o morador cadastra e remove um veículo da própria unidade.
Em `apps/web/test/e2e/admin.e2e.ts`, o morador não vê a administração; o síndico cria um papel,
convida alguém já com ele e a pessoa entra pelo link de primeiro acesso num navegador sem sessão; o
síndico suspende e reativa esse membro, a auditoria mostra quem suspendeu, e um espaço criado com a
grade da semana é desativado. Em `apps/web/test/e2e/people.e2e.ts` está a etapa de cadastro do
E2E-01 pela tela: o síndico cria bloco, unidade e vaga, cadastra a moradora com CPF e a convida com o
mesmo CPF; ela entra pelo link já com a unidade do cadastro e pede para trocar o telefone, o síndico
aprova e o telefone novo aparece no cadastro; o vínculo encerrado segue no histórico e volta a ser
aberto por Membros. Em `apps/web/test/e2e/platform.e2e.ts`, o E2E-01 começa pela plataforma: o admin
da plataforma, sem condomínio, cria um plano e um cliente, abre e ativa a assinatura, cadastra o
condomínio e convida o primeiro síndico, que entra pelo link já com a administração do condomínio
novo; suspender o cliente tira o acesso dele no login. Em `apps/web/test/e2e/spaces.e2e.ts`, o síndico
muda as regras de um espaço pela página dele, fecha um sábado com uma exceção e bloqueia a manhã de
outro, e o morador não encontra horário no sábado fechado nem na manhã bloqueada ao reservar. A
troca de senha tem E2E na API (`apps/api/test/e2e/password.e2e.ts`: as outras sessões caem, a senha
antiga deixa de entrar, senha atual errada responde 403) e no navegador
(`apps/web/test/e2e/account.e2e.ts`: Minha conta mostra os dados e troca a senha sem tirar a pessoa
da tela). Os dois usam uma conta criada por convite no próprio arquivo, para não mexer na senha das
contas compartilhadas do seed. O E2E-18 está em `apps/api/test/e2e/password-reset.e2e.ts` e, pelo
navegador, em `apps/web/test/e2e/password-reset.e2e.ts`: a pessoa pede o link no login, abre o email
e entra com a senha nova. Os dois Playwright sobem a caixa SMTP `support/mail-sink.mjs` junto da API,
e os testes leem os emails dela (ADR-0028).

## Fixtures Playwright (evitar duplicação de setup)

`authenticatedUser`, `residentUser`, `adminUser`, `condominium`, `unit`, `space`, `reservation`.
Cada fixture cria e limpa seu próprio dado via API/seed — nunca depende de estado
deixado por outro teste.

## Onde rodar cada camada no CI

Install → Lint → Typecheck → Unit → Integration (Postgres em container) → Build → E2E →
Security (dependência + secrets scan) → Deploy. Nenhum merge para `dev` ou `master` sem os
checks obrigatórios passando.
