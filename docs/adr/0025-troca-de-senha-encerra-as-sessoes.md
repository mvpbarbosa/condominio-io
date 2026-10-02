# ADR-0025: Troca de senha encerra todas as sessões

- Status: aceita
- Data: 2026-10-02
- Contexto: ADR-0008, ADR-0009, ADR-0019, `docs/04-api.md` (Sessão)

## Contexto

O ADR-0008 deixou a troca de senha para depois. Quem já tem acesso não tinha como trocar a senha, e
a recuperação de acesso (RF-002) depende do provedor de email ou WhatsApp, ainda em aberto
(docs/07). A troca pelo próprio usuário, autenticado e confirmando a senha atual, não depende de
canal nenhum.

## Decisão

1. **Rota:** `POST /me/password` com `{ currentPassword, newPassword }`, para o usuário autenticado.
   A senha nova passa pelo mesmo value object do primeiro acesso, e o hash é Argon2id (ADR-0008).
2. **Senha atual errada responde 403 `CURRENT_PASSWORD_INVALID`.** Não é 401, porque quem chama já
   está autenticado, e o cliente trataria 401 como sessão vencida.
3. **A troca revoga todas as sessões do usuário**, todas as famílias de refresh token, inclusive a
   de quem trocou. Quem conhecia a senha antiga, ou tinha uma sessão aberta em outro aparelho, não
   continua dentro. O frontend entra de novo com a senha nova logo depois da troca.
4. **Mesmo limite de requisições do login**, porque a rota confere uma senha. O limite saiu para
   uma constante única (`presentation/auth-rate-limit.ts`), usada por login, aceite de convite e
   troca de senha.
5. **Auditoria:** o evento `identity.user.password-changed` entra na trilha do tenant do usuário,
   sem antes nem depois, porque nada da senha vai para lá (ADR-0019).

## Alternativas consideradas

- **Manter a sessão de quem trocou:** exigiria o refresh token atual na requisição, que no frontend
  fica no cookie do servidor do Next e não chega à API nessa rota. Entrar de novo com a senha nova
  dá o mesmo resultado para quem trocou, sem esse acoplamento.
- **Responder 401 na senha atual errada:** confundiria com sessão vencida e levaria o frontend a
  tentar renovar a sessão ou mandar para o login.
- **Recuperação por link gerado pela administração**, sem provedor: o usuário é único na
  plataforma e pode ter acesso a condomínios de outros clientes, então um síndico geraria acesso a
  dados fora do condomínio dele. Fica para quando o provedor for decidido.

## Consequências

- `RefreshTokenRepository.revokeAllForUser` revoga as famílias do usuário de uma vez.
- O frontend ganhou a tela Minha conta, com os dados, os acessos e a troca de senha.
- A recuperação de acesso sem login (RF-002) continua dependendo do provedor de mensagens.
