# ADR-0009: RBAC, contexto de condomínio e papéis de plataforma

- Status: Aceito
- Data: 2026-09-29

## Contexto

docs/04 define permissões por rota (`reservation.approve`, `role.manage` e afins), mas a matriz de
papéis era pendência aberta de docs/07. Além disso, rotas tenant-scoped como `POST /spaces` não
trazem o condomínio no caminho, então faltava definir de onde vem o condomínio do contexto. Por
fim, RN-071/072 exige administração de plataforma separada, e o admin de plataforma não tem
membership em condomínio, que era o único caminho para receber papel.

## Decisão

1. **Catálogo de permissões no código** (`identity/domain/permissions.ts`), derivado das rotas de
   docs/04. É a fonte de verdade: o seed cria as linhas de `Permission` a partir dele e os DTOs só
   aceitam chaves do catálogo.
2. **Três papéis padrão de condomínio**, com RN-062 respeitada (síndico e administrador não são
   equivalentes):
   - **síndico**: todas as permissões do condomínio, incluindo configuração, papéis e auditoria;
   - **administrador**: operação do dia a dia (moradores, veículos, espaços, reservas, comunicados,
     solicitações), sem `role.manage`, `audit.read` nem `condominium.manage`;
   - **morador**: autoatendimento (criar e cancelar a própria reserva, cadastrar veículo, ler
     espaços e unidade), sem aprovar nem rejeitar reserva.
3. **Condomínio do contexto vem do header `X-Condominium-Id`**, validado contra as memberships
   ativas do usuário. Alternativa descartada: repetir `condominiumId` no caminho de toda rota, o que
   mudaria os contratos já definidos em docs/04 e ainda exigiria a mesma validação.
4. **Cadeia de autorização em dois guards**: `CondominiumContextGuard` resolve membership ativa e
   confirma que o condomínio pertence ao tenant do token (`TENANT_MISMATCH`); `PermissionsGuard`
   compara as permissões da membership com as exigidas pela rota. Sem membership ativa o acesso é
   negado mesmo com id válido, que é a proteção contra IDOR de docs/03.
5. **Papéis globais em `user_roles`**: papel com `condominiumId` nulo é de plataforma e é atribuído
   direto ao usuário, porque admin de plataforma não tem condomínio. O domínio impede misturar
   escopos: papel de condomínio não aceita permissão de plataforma e vice-versa.
6. **Papéis padrão do sistema são imutáveis** (`isSystemDefault`): alterá-los mudaria o acesso de
   todos que os usam. Quem precisa de variação cria um papel novo.
7. **Seed idempotente** (`prisma/seed.ts`, rodado por `prisma db seed`) cria o catálogo de
   permissões, o tenant reservado da plataforma e o papel `platform-admin`. Roda em qualquer
   ambiente sem duplicar dados.
8. **Rate limit das rotas de `/auth` configurável** (`AUTH_RATE_LIMIT_MAX`,
   `AUTH_RATE_LIMIT_TTL_MS`). Metadata de decorator é estática, então o controller lê
   `process.env` nesse único ponto; os valores também passam pela validação de ambiente.

## Alternativas consideradas

- **Permissões no access token**: evitaria consulta por requisição, mas mudança de papel só valeria
  no próximo refresh, o oposto do que ADR-0008 decidiu.
- **Subdomínio por condomínio** em vez de header: exigiria roteamento por host e um campo de slug
  antes de existir tela de seleção de condomínio.
- **Membership artificial num condomínio de plataforma**: evitaria a tabela nova, mas criaria um
  condomínio falso, poluindo consultas e relatórios.

## Consequências

- Todo endpoint tenant-scoped novo usa `JwtAuthGuard`, `CondominiumContextGuard` e
  `PermissionsGuard` com `@RequirePermissions`, e o frontend precisa enviar `X-Condominium-Id`.
- Criar condomínio passa a exigir a criação dos três papéis padrão, o que entra no PR de
  condomínio.
- O cache das permissões por requisição fica para quando o volume justificar; hoje cada requisição
  consulta membership e papéis.
