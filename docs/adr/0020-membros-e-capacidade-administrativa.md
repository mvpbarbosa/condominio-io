# ADR-0020: Membros e capacidade administrativa

- Status: aceita
- Data: 2026-09-30
- Contexto: `docs/01-domain-model.md` (seções 2.1, 4 e 6), `docs/04-api.md`, ADR-0009, ADR-0010,
  ADR-0018, ADR-0019

## Contexto

RF-050 pede que o condomínio gerencie seus usuários, e RN-065 exige capacidade administrativa
suficiente no condomínio. O identity já tinha papéis configuráveis (ADR-0009) e convite (ADR-0010),
mas faltavam três coisas:

- não havia como trocar o papel de um membro, embora o aceite dissesse que ajustes ficam com o
  síndico;
- não havia como suspender um membro;
- todo convite entrava como `morador`. Num condomínio recém-criado pela plataforma não existe
  ninguém para promover o primeiro síndico, e a plataforma não entra em condomínio (RN-071/072).

## Decisões

### 1. Gerir membros é administrar papéis

`GET /members`, `PUT /members/:id/roles` e as rotas de suspensão e reativação exigem `role.manage`,
que por padrão é só do síndico (RN-062). Uma chave nova de permissão obrigaria a reescrever o
papel `sindico` de todo condomínio existente para dar o mesmo acesso que `role.manage` já dá.

A troca substitui a lista inteira de papéis, nunca vazia: tirar o acesso é suspender. Membro
suspenso perde o acesso só àquele condomínio, porque os guards já exigem membership ativa.

### 2. Capacidade administrativa é ter quem administre papéis

RN-065 fica concreto assim: o condomínio mantém ao menos um membro ativo, de usuário ativo, com
`role.manage`. Sem ninguém assim, nenhum membro devolve acesso a outro, e só uma intervenção no
banco destravaria o condomínio. Trocar papéis, suspender ou tirar `role.manage` de um papel que
violaria isso responde 409 `ADMINISTRATIVE_CAPACITY_REQUIRED`.

A checagem roda em transação sob uma trava por condomínio (`pg_advisory_xact_lock`, a mesma técnica
do ADR-0018). Sem ela, dois síndicos rebaixando um ao outro ao mesmo tempo passariam juntos, cada
um contando o outro como a capacidade que sobra. O teste de integração força essa corrida e falha
sem a trava.

### 3. Convite pode conceder papel

`Invitation.roleId` guarda o papel do condomínio que o aceite concede. Sem ele, o convidado entra
como `morador`, como antes. Convidar com papel é atribuir papel, então exige `role.manage` além de
`identity.invite`: o administrador convida moradores, mas não convida alguém como síndico. É isso
que permite à plataforma convidar o primeiro síndico de um condomínio novo.

### 4. Mudanças de membro são auditadas

Troca de papéis, suspensão e reativação publicam `identity.membership.roles-changed`,
`identity.membership.suspended` e `identity.membership.reactivated`, e a trilha de auditoria guarda
os papéis de antes e de depois (RN-069, ADR-0019).

## Alternativas consideradas

- **Permissão `member.manage` separada**: daria para ter quem suspende sem mexer em papéis, mas o
  MVP não tem esse perfil, e a chave nova exigiria reescrever os papéis de todos os condomínios.
- **Contar o papel `sindico` em vez de `role.manage`**: um papel personalizado com `role.manage`
  também administra, e o nome do papel não é regra de domínio.
- **Convidar como morador e promover depois**: não resolve o condomínio novo, em que não há quem
  promova.

## Consequências

- Todo caminho que pode tirar `role.manage` de alguém passa pela trava e pela policy.
- Convidar um usuário já ativo continua respondendo `EMAIL_ALREADY_REGISTERED`. Entrar num segundo
  condomínio do mesmo tenant (RN-002) pede um aceite autenticado, que fica para uma próxima entrega.
- Cobertura: unitário da entidade, da policy e dos use cases; integração da contagem, da leitura,
  da trava e da corrida entre dois rebaixamentos; E2E-15.
