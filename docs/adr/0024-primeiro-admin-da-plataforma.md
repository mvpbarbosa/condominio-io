# ADR-0024: Primeiro admin da plataforma por comando

- Status: aceita
- Data: 2026-10-01
- Contexto: ADR-0008, ADR-0009, ADR-0021, `apps/api/prisma/seed.ts`

## Contexto

O seed (ADR-0009) cria o catálogo de permissões, o tenant reservado da plataforma e o papel
`platform-admin`, mas nenhuma conta. Todo acesso novo nasce de convite (RN-015), e convite pertence a
um condomínio; quem cria cliente, condomínio e o convite do primeiro síndico é o admin da plataforma
(ADR-0021). Numa instalação nova, ninguém tem esse papel, então não há como começar. Administrar
usuários da plataforma pela tela (RF-059) ficou para depois no ADR-0021.

## Decisão

Um comando cria o primeiro admin: `npm run platform:admin --workspace @condominio/api`, com
`PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_NAME` e `PLATFORM_ADMIN_PASSWORD` no ambiente. Ele:

1. Exige que o seed já tenha rodado (tenant reservado e papel global) e para com a orientação de
   rodar o seed se faltar.
2. Valida email, nome e senha com os mesmos value objects da API, e grava a senha só em hash
   Argon2id (ADR-0008).
3. Cria pessoa e conta ativa no tenant da plataforma e atribui o papel global em `user_roles`, numa
   transação.
4. É idempotente: rodar de novo não duplica nada e nunca troca a senha de quem já existe; conta da
   plataforma sem o papel recebe o papel.
5. Recusa email que já é de um cliente. Conta de cliente com papel global misturaria os dois lados
   que o ADR-0021 separa, e o tenant do cliente poderia ser suspenso com o admin dentro.

A senha vem do ambiente, nunca de argumento, para não aparecer na lista de processos. O comando não a
escreve em log.

## Alternativas consideradas

- **Seed criando o admin com credenciais do ambiente**: misturaria dado de ambiente com o catálogo,
  que o seed recria em todo deploy, e cada deploy precisaria das credenciais.
- **Cadastro aberto do primeiro usuário**: uma rota pública que vira admin enquanto não há admin é
  uma corrida que um estranho pode ganhar numa instalação recém-publicada.
- **Convite sem condomínio**: o convite é do condomínio (RN-015) e o aceite cria membership; abrir
  exceção no aggregate só para o primeiro acesso não compensa um comando de uso único.
- **SQL à mão**: funciona, mas obriga a gerar o hash Argon2id fora da aplicação e a conhecer as
  tabelas de papel global.

## Consequências

- `apps/api/prisma/platform-admin.ts` (a regra, testada em integração) e
  `apps/api/prisma/bootstrap-platform-admin.ts` (o comando). O id do tenant reservado saiu do seed
  para `apps/api/prisma/platform.ts`, para o comando usar sem rodar o seed.
- docs/09 passa a descrever o primeiro acesso: migrations, seed, primeiro admin, e o cadastro do
  cliente e do condomínio pela tela.
- Quando a administração de usuários da plataforma (RF-059) existir, este comando continua só como
  ponto de partida de instalação nova.
