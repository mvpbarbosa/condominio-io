# ADR-0008: Autenticação e sessão

- Status: Aceito
- Data: 2026-09-25

## Contexto

docs/04 define `POST /auth/login`, `POST /auth/refresh`, `GET /me` e `GET /me/memberships`, mas não
define como a sessão é representada nem como o login descobre o tenant da conta. O schema entregue
na Fase 0 não tinha tabela de refresh token, e o email era único por tenant
(`[tenantId, email]`), o que torna email e senha ambíguos quando a mesma pessoa existe em dois
tenants.

## Decisão

1. **Email único na plataforma**: uma conta por pessoa em todo o SaaS. O login recebe email e senha,
   sem informar tenant, e os condomínios vêm dos memberships (RN-002). Migration troca
   `[tenantId, email]` por `email` único.
2. **Access token JWT** (HS256, `JWT_ACCESS_SECRET`), curto por padrão (`ACCESS_TOKEN_TTL_SECONDS`,
   900 s), com apenas `sub` e `tenantId` nas claims. Permissões não entram no token: são conferidas
   no servidor a cada requisição (guard de RBAC, próximo PR), para revogação ter efeito imediato.
3. **Refresh token opaco** de 32 bytes aleatórios, guardado apenas como hash SHA-256
   (`REFRESH_TOKEN_TTL_DAYS`, 30 dias). SHA-256 basta aqui porque o token é aleatório e não há o que
   adivinhar; senha continua em argon2id, que é lento de propósito.
4. **Rotação com família e detecção de reuso**: cada refresh rotaciona o token, marcando o anterior
   como revogado e apontando para o substituto. Se um token **já substituído** reaparecer, é sinal de
   vazamento e a família inteira do login é revogada. Token revogado sem substituto (logout,
   bloqueio do usuário, família já derrubada) responde sessão inválida, não reuso.
5. **`POST /auth/logout`** (rota nova, documentada em docs/04) revoga a família da sessão
   apresentada. É idempotente e não diferencia token desconhecido, para não servir de oráculo.
6. **Resposta uniforme de credencial inválida**: email inexistente, senha errada e conta inapta
   (convidada ou bloqueada) respondem o mesmo `INVALID_CREDENTIALS`. O login ainda verifica um hash
   descartável quando o email não existe, para não responder mais rápido nesse caso e permitir
   enumeração de contas por tempo.
7. **Erros de domínio mapeados para HTTP** em `core/errors`: cada `code` tem status próprio
   (`INVALID_CREDENTIALS` 401, `USER_BLOCKED` 403, `VALIDATION_ERROR` 400) e um code sem mapeamento
   responde 400, nunca 500.
8. **Rate limit de 10 requisições por minuto por IP** nas rotas de `/auth`, mais apertado que o
   limite global, porque são o alvo natural de força bruta.
9. **Busca por id fora do tenant** só existe em `findByIdForSession`, usada quando o id vem de uma
   sessão nossa. O `/me` continua escopado pelo tenant do token.

## Alternativas consideradas

- **Tenant na requisição** (header ou subdomínio): manteria email único por tenant, mas exigiria
  campo de slug, migration e uma forma do frontend descobrir o slug antes do login.
- **Login em dois passos** (informar email e escolher o tenant): revelaria em quais tenants um email
  existe.
- **Refresh token como JWT sem tabela**: zero consulta, mas logout e bloqueio de usuário não teriam
  efeito antes da expiração.
- **Permissões dentro do access token**: economizaria consultas, mas mudança de papel só valeria no
  próximo refresh.

## Consequências

- Uma pessoa que precise de contas em dois tenants precisa de emails diferentes. Se isso virar
  requisito real, a decisão volta à mesa.
- Falta ainda: definição e troca de senha (PR de convites), guard de membership e permissão (PR de
  RBAC), bloqueio por tentativas repetidas e limpeza de tokens expirados (PR de jobs).
- Todo novo segredo exigido em produção entra na validação de ambiente com recusa do valor de
  desenvolvimento, como já acontece com `CPF_HASH_SECRET` e `JWT_ACCESS_SECRET`.
