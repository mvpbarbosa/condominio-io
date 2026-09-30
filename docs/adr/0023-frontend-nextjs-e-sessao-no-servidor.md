# ADR-0023: Frontend Next.js com a sessão no servidor

- Status: aceita
- Data: 2026-09-30
- Contexto: `docs/03-architecture.md`, `docs/04-api.md`, `docs/09-local-setup.md`, ADR-0001,
  ADR-0008, ADR-0013

## Contexto

O ADR-0001 deixou o frontend para quando ele começasse, com a stack de docs/03: Next.js, React,
TypeScript, TanStack Query, Tailwind, shadcn/ui, React Hook Form e Zod. A API emite access token
curto e refresh token com rotação e detecção de reuso (ADR-0008), e limita requisições por IP.
Faltava decidir onde os tokens ficam no navegador e como as telas chegam à API.

## Decisões

### 1. Versões

Next.js 16 (App Router), React 19.3, Tailwind 4, TanStack Query 5, React Hook Form 7 com Zod 4,
Vitest 5 e Playwright 1.63, os mesmos majors que a API usa onde há sobreposição. Os componentes
seguem o padrão do shadcn/ui, escritos no próprio repositório em `apps/web/src/components/ui`, sem
dependência de biblioteca de componentes. A interface é em português.

### 2. O navegador nunca vê os tokens

As route handlers do Next fazem o papel de BFF:

- `POST /api/session` faz o login;
- `POST /api/session/invitation` aceita o convite;
- `DELETE /api/session` faz o logout;
- `/api/proxy/*` repassa as chamadas para a API.

Os tokens ficam em cookies `httpOnly`, `SameSite=Lax`, `Secure` em produção, só para as rotas `/api`,
e o JavaScript da página não os lê. Um terceiro cookie, sem segredo, diz apenas que há sessão, para
as páginas redirecionarem ao login sem consultar a API. O proxy põe o access token no
`Authorization`; quando ele venceu, renova uma vez com o refresh token e grava os cookies novos.

Escrita nas rotas do BFF só é aceita de requisição com `Origin` da própria origem, além do
`SameSite`. Guardar o token em `localStorage` deixaria qualquer script injetado ler a sessão, e cookie
direto da API exigiria CORS com credenciais e o mesmo domínio para os dois.

### 3. Renovação compartilhada

Várias chamadas da mesma tela podem encontrar o access token vencido ao mesmo tempo. Todas
renovariam com o mesmo refresh token, e a API trataria o segundo uso como reuso e derrubaria a
sessão (ADR-0008). O BFF compartilha a renovação por token dentro do processo e guarda o resultado
por 30 segundos para a chamada que chegar com o cookie antigo logo depois. Com mais de uma instância
do frontend, a mesma sessão precisa cair na mesma instância, ou a API precisa de uma janela de
tolerância para o token recém-rotacionado.

### 4. IP do cliente até a API

Atrás do BFF, toda requisição chegaria à API com o IP do servidor do Next, e o limite por IP valeria
para todos os usuários juntos. O BFF repassa o `X-Forwarded-For` que recebeu, e a API passa a ter
`TRUST_PROXY`: só a rede listada ali pode informar o IP do cliente, e vazio mantém o IP da conexão.
Em produção, o frontend fica atrás de um proxy que sobrescreve o `X-Forwarded-For`.

### 5. `/me` monta a navegação

`GET /me` passou a trazer, por condomínio, nome, fuso, papéis e permissões, e as permissões de
plataforma do usuário. A tela mostra o que o usuário pode fazer, e a API continua conferindo a
permissão em cada requisição. O condomínio escolhido fica no `localStorage` e vai no
`X-Condominium-Id` de cada chamada. Hora de reserva aparece no fuso do condomínio, nunca no do
navegador (ADR-0013).

### 6. Testes

Unitários com Vitest e Testing Library: cliente da API, proxy, renovação compartilhada e formulários.
O E2E do frontend dirige um Chromium de verdade contra a API buildada e o Next em modo produção,
em portas próprias, com o mesmo seed do E2E da API.

## Alternativas consideradas

- **Tokens em `localStorage` ou memória**: expostos a script injetado; em memória, a sessão some a
  cada recarga.
- **Cookie emitido pela própria API**: exigiria CORS com credenciais e amarraria os domínios.
- **Biblioteca de sessão pronta (NextAuth/Auth.js)**: a sessão já é da API, com rotação e reuso; uma
  segunda camada de sessão duplicaria a regra.

## Consequências

- Nova variável na API: `TRUST_PROXY`. No frontend: `API_URL` e `COOKIE_SECURE` (docs/09).
- O CI instala o Chromium antes do E2E, e o E2E da raiz roda as duas suítes.
- A etapa de painel do E2E-01 passa a ser coberta pelo E2E do frontend.
