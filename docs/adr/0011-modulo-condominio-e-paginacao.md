# ADR-0011: Módulo de condomínio, onboarding e paginação

- Status: aceita
- Data: 2026-09-29
- Contexto: `docs/01-domain-model.md`, `docs/04-api.md`, ADR-0009, ADR-0010

## Contexto

O módulo de condomínio traz a estrutura física (condomínio, blocos, unidades) e é o primeiro
contexto criado por um administrador de plataforma, não por alguém de dentro do condomínio. Ele
também é o primeiro com rota de plataforma, rota aninhada em condomínio e listagem paginada, três
coisas que ainda não tinham padrão definido.

## Decisões

### 1. Onboarding cria os papéis padrão junto com o condomínio

`CreateCondominiumUseCase` grava o condomínio e os papéis `sindico`, `administrador` e `morador`
dentro do mesmo `TransactionRunner` (ADR-0010). Condomínio sem papel padrão deixaria o primeiro
convite sem papel para atribuir, e o convidado entraria sem permissão nenhuma.

O catálogo de permissões pertence ao identity, então este contexto declara o port
`CondominiumRoleProvisioner` e a dependência entre módulos fica em um único adaptador de
infraestrutura (`IdentityRoleProvisioner`). O domínio e a aplicação do condomínio não conhecem
`Role` nem `permissions.ts`.

Alternativa descartada: publicar `CondominiumCreated` e deixar o identity reagir. O barramento é
in-process e sem retry (ADR-0010), então uma falha de consumidor deixaria o condomínio sem papéis,
que é justamente o estado que esta decisão evita.

### 2. Rota de plataforma tem guard próprio

`PlatformPermissionsGuard` resolve a permissão a partir dos papéis globais do usuário
(`user_roles`), sem condomínio no contexto. `PermissionsGuard` continua lendo a permissão da
membership. Os dois usam o mesmo `@RequirePermissions`, e cada rota escolhe a cadeia de guards
conforme o escopo: um admin de plataforma não ganha acesso a condomínio nenhum, e um síndico não
cria condomínio.

### 3. Rota aninhada informa o contexto pelo path

`CondominiumContextGuard` passou a aceitar o condomínio pelo parâmetro de rota `condominiumId`,
caindo para o header `X-Condominium-Id` quando a rota não é aninhada. Se os dois vierem e
divergirem, a resposta é 400 `CONDOMINIUM_CONTEXT_MISMATCH`: escolher silenciosamente um dos dois
esconderia um erro de cliente que pode virar acesso indevido. O parâmetro tem nome explícito,
porque `:id` em outras rotas é o id do recurso, não do condomínio.

### 4. Endereço é value object, CNPJ também, settings fica opaco

`Address` valida UF e CEP e é persistido como jsonb em uma coluna só, como previsto em docs/01.
`Cnpj` valida dígitos verificadores e vive em `shared`, ao lado de `Cpf`, mas sem mascaramento: o
CNPJ do condomínio não é dado pessoal.

`settings` continua um objeto opaco com default `{}`. Nenhuma regra do MVP lê chave de settings (as
regras de reserva ficam em `Space`), e criar chaves agora seria inventar configuração sem
requisito. A coluna existe, o domínio devolve uma cópia e a API ainda não expõe edição.

### 5. Paginação

Primeiro endpoint de listagem, então o helper de docs/04 nasceu aqui: `page`, `limit` (máximo 100)
e `sort=campo:asc|desc`, resposta `{ data, meta: { page, limit, total } }`. O campo de ordenação
passa por allowlist declarada pelo endpoint (`parseSort`), para o cliente não ordenar por coluna
arbitrária. Query string chega como texto, então os campos numéricos declaram `@Type(() => Number)`.

Um handler usa um único DTO de query: com `forbidNonWhitelisted`, dois DTOs no mesmo handler fazem
cada um rejeitar os campos do outro. Filtro de listagem estende `PageQueryDto`.

## Consequências

- Todo condomínio novo já nasce com os três papéis padrão, e o convite do módulo de identidade
  funciona no primeiro uso.
- Rotas aninhadas dispensam o header, e o cliente não precisa manter dois contextos em sincronia.
- O próximo módulo com listagem reaproveita `core/pagination` sem redecidir nada.
- Enquanto `settings` não tiver chave definida, mudança de configuração por condomínio exige nova
  decisão e migração de leitura.
