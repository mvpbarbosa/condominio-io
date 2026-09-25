# ADR-0007: Base de domínio e modelagem do identity

- Status: Aceito
- Data: 2026-09-25

## Contexto

A Fase 2 (docs/07) começa pelo identity. Antes dos use cases, o projeto precisa de uma base de
domínio compartilhada e das entidades centrais, respeitando a regra de dependência de docs/03: o
domínio não importa framework nem ORM. Três decisões de domínio estavam em aberto na
documentação e foram fechadas com o responsável do produto.

## Decisão

### Base compartilhada (`src/shared/domain`)

- `Entity` com igualdade por identidade e `AggregateRoot` que acumula domain events. Os eventos
  ficam no aggregate e só são publicados depois do commit (docs/01 seção 6); o barramento entra
  junto com o primeiro emissor, no PR de convites.
- `DomainError` abstrato com `code` estável, e `InvalidValueError` (`VALIDATION_ERROR`) para
  entrada inválida. Mensagens nunca repetem o valor recebido, que pode ser dado pessoal.
- Value objects que atravessam módulos ficam aqui: `Email`, `Phone` e `Cpf`. Os específicos de um
  contexto (`LicensePlate`, `DateRange`, `TimeRange`) nascem no módulo que os usa.

### Entidades do identity

- Entidades são classes com estado privado e fábricas estáticas: `create`/`invite` aplicam as
  invariantes, `restore` hidrata o que vem do banco sem revalidar.
- `Person` existe sem conta de acesso (RN-006, RN-007). `User` nasce `INVITED` e só vira `ACTIVE`
  ao definir senha (RN-015, RN-016); usuário bloqueado não ativa nem autentica.
  `CondominiumMembership` carrega os papéis por condomínio (RN-061).
- `User.toJSON` omite o hash de senha e `Cpf.toJSON` devolve a versão mascarada, para o dado não
  vazar em log ou resposta por acidente (docs/06).

### CPF

- O value object valida formato e dígito verificador, expõe `last4` e versão mascarada, e guarda
  os dígitos. A derivação do hash é um port (`CpfHasher`) implementado na infraestrutura com
  HMAC-SHA256 e `CPF_HASH_SECRET` (ADR-0004). Em produção a configuração recusa o segredo de
  desenvolvimento.

### Decisões tomadas para as próximas etapas do identity

- **Refresh token**: tabela dedicada com hash e rotação, permitindo revogar sessão e detectar
  reuso de token roubado. Entra com migration no PR de autenticação.
- **Administração da plataforma** (RN-071/072): tenant reservado criado no seed, com roles globais
  (`Role.condominiumId` nulo) e sem membership, em vez de tornar `User.tenantId` opcional.
- **Roles e permissões padrão**: a matriz é derivada das rotas de docs/04 e entregue como seed no
  PR de RBAC, para revisão.

## Alternativas consideradas

- **Entidades anêmicas com validação no use case**: espalharia a mesma invariante por vários use
  cases, exatamente o que docs/01 proíbe.
- **CPF guardando o hash dentro do value object**: obrigaria o domínio a conhecer segredo e
  algoritmo, quebrando a regra de dependência.
- **Ports só no PR seguinte**: as interfaces de repositório definem o contrato que os use cases de
  autenticação vão consumir; declará-las agora evita retrabalho no próximo PR.

## Consequências

- Os repositórios Prisma e os use cases entram no PR de autenticação, implementando os ports já
  definidos aqui.
- Erros de domínio ainda não têm mapeamento HTTP: ele entra junto com o primeiro endpoint, no
  mesmo PR, reaproveitando o envelope do ADR-0005.
- Toda entidade tenant-scoped só é buscada com o tenant no argumento, nunca por id puro (docs/03).
