# ADR-0021: Plataforma: tenants, planos e assinaturas

- Status: aceita
- Data: 2026-09-30
- Contexto: `docs/01-domain-model.md` (seções 2.10 e 8), `docs/04-api.md`, ADR-0009, ADR-0011,
  ADR-0019, ADR-0020

## Contexto

RF-056, RF-057 e RF-058 pedem que a plataforma gerencie tenants, planos e assinaturas, e RN-073
diz que planos e assinaturas fazem parte do modelo SaaS. Até aqui só existia criar condomínio
num tenant já existente (ADR-0011). Tenant novo só nascia pelo seed, e o condomínio criado pela
plataforma ficava sem ninguém que convidasse o primeiro síndico.

Duas decisões continuam em aberto nos documentos de origem: os detalhes da cobrança externa e os
limites comerciais dos planos. Esta entrega não as decide.

## Decisões

### 1. Tenant ativo, suspenso ou cancelado, e o acesso segue a situação

O tenant nasce ativo. Suspender e reativar vão e voltam, e cancelar é definitivo: um cliente que
volta vira um tenant novo, com dados separados.

Tenant que não está ativo não abre sessão. Login, refresh e aceite de convite respondem 403
`TENANT_ACCESS_BLOCKED`, e a senha é conferida antes, para a resposta não revelar a situação a quem
não tem a conta. `findCondominiumAccess` passou a exigir tenant ativo, então as rotas de condomínio
param na hora. O access token já emitido continua valendo até vencer (15 minutos), porque conferir
o tenant a cada requisição autenticada só por JWT custaria uma consulta em toda chamada. O refresh
não derruba a família de sessões: quando o tenant é reativado, a sessão volta.

### 2. A casa da administração não é cliente

Tenant com usuário que tem papel de plataforma não aparece na lista e não muda de situação (403
`PLATFORM_TENANT_IMMUTABLE`). Suspender esse tenant trancaria a própria administração da plataforma
para fora. A regra olha o papel, não um id fixo, e vale igual para o tenant reservado do seed e para
qualquer outro que venha a abrigar administradores.

### 3. Plano com preço em texto e limites opacos

O preço é texto com até duas casas (`"149.90"`), guardado em `numeric(10,2)`, para nunca passar por
ponto flutuante. O nome do plano é único. `limits` é um objeto guardado e devolvido como veio: sem
a decisão sobre os limites comerciais, qualquer regra que o lesse seria inventada.

### 4. Uma assinatura aberta por tenant, com a cobrança fora

A assinatura começa em `TRIALING` ou `ACTIVE`, com o fim do período no futuro. Segue
`TRIALING → ACTIVE | PAST_DUE | CANCELLED`, `ACTIVE ↔ PAST_DUE`, e cancelada é definitiva. A
plataforma registra o que o provedor de cobrança informou; a situação da assinatura não muda o
acesso de ninguém. Quem corta o acesso é a suspensão do tenant, que é um ato explícito.

No máximo uma assinatura não cancelada por tenant: a checagem de aplicação responde cedo, e o
índice único parcial `subscriptions_one_open_per_tenant` barra duas criações simultâneas.

### 5. A plataforma convida o primeiro síndico

`POST /platform/condominiums/:condominiumId/invitations` cria o convite no tenant do condomínio com
o papel `sindico`, usando o convite com papel do ADR-0020. A plataforma não ganha membership nem
acesso ao condomínio (RN-071/072): o síndico que aceita é quem passa a administrar. Desde o
ADR-0030, quem a plataforma convida é o primeiro administrador.

### 6. Tudo auditado

Criação e mudança de tenant e de assinatura entram na trilha do tenant afetado, com o admin da
plataforma como ator. Plano não pertence a tenant nenhum, então fica na trilha do tenant de quem
agiu (ADR-0019).

## Alternativas consideradas

- **Situação da assinatura cortando o acesso**: `PAST_DUE` bloquearia o condomínio por uma regra de
  cobrança que ainda não foi decidida.
- **Conferir o tenant a cada requisição**: fecharia a janela do access token, mas com uma consulta a
  mais em toda chamada. Quinze minutos de janela são aceitáveis para uma suspensão administrativa.
- **Proteger só o id do tenant reservado**: não protegeria outro tenant que abrigue administradores
  da plataforma.
- **Limites do plano como colunas**: fixaria agora limites comerciais que ainda não existem.

## Consequências

- Novas rotas: tenants, planos, assinaturas e o convite do primeiro síndico (docs/04). O cadastro
  inteiro de um cliente novo passa a ser feito pela API.
- Migration `20260930120000_platform_catalog`: `plans.name` único, `created_at`/`updated_at` em
  planos e `updated_at` em assinaturas, e o índice parcial de assinatura aberta.
- Ficam para depois: administrar usuários da plataforma (RF-059), métricas (RF-060), suporte
  administrativo (RF-061) e a leitura da trilha de auditoria da própria plataforma.
- Cobertura: unitário do domínio e dos use cases; integração do preço, dos dois índices, da leitura
  e do corte de acesso; E2E-16.
