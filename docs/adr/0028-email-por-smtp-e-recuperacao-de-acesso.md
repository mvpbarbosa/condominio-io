# ADR-0028: Email por SMTP e recuperação de acesso

- Status: aceita
- Data: 2026-10-22
- Contexto: ADR-0008, ADR-0010, ADR-0025, `docs/04-api.md` (Sessão), `docs/07-development-plan.md`

## Contexto

O provedor de email ficou em aberto desde o começo (docs/07), e com ele duas coisas: quem esquece a
senha não tinha como voltar a entrar (RF-002), e o convite dependia de quem convidou copiar o link
e mandar por fora. O ADR-0025 descartou o link de recuperação gerado pela administração, porque o
usuário é único na plataforma e um síndico geraria acesso a condomínios de outros clientes.

## Decisão

1. **SMTP como canal.** Todo provedor oferece SMTP (SES, SendGrid, Mailgun, o servidor do próprio
   domínio), então escolher ou trocar de provedor é configurar `SMTP_HOST`, `SMTP_PORT`,
   `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` e `MAIL_FROM`, sem mudar código. O envio passa pela
   porta `MailSender` (`shared/application/mail-sender.ts`), com o `nodemailer` em `core/mail`. Sem
   `SMTP_HOST` o email fica desligado: nada sai, e em desenvolvimento o texto vai para o log.
2. **Convite também por email.** Criar o convite manda o link ao convidado e responde
   `emailSent`. A tela continua mostrando o link uma única vez, para o caso de o email não chegar;
   falha no envio não desfaz o convite.
3. **Recuperação de acesso:**
   - `POST /auth/password-reset` com `{ email }` responde 202 sempre, exista a conta ou não, e o
     email sai sem a resposta esperar por ele, para nem a resposta nem o tempo revelarem quem tem
     acesso. Só conta ativa de tenant ativo recebe; convidado sem senha segue pelo convite.
   - O link (`APP_URL/redefinir-senha/<token>`) leva um token opaco de alta entropia, e o banco
     guarda só o hash (`password_reset_tokens`). Vale `PASSWORD_RESET_TTL_MINUTES` (60 por padrão)
     e uma vez só; pedido novo encerra os anteriores, e no máximo três pedidos por conta por hora
     geram email, além do limite por IP das rotas de `/auth`.
   - `POST /auth/password-reset/confirm` com `{ token, password }` troca a senha, derruba todas as
     sessões do usuário, como a troca de senha (ADR-0025), e abre uma sessão nova, como o aceite do
     convite. Link desconhecido, vencido ou usado responde 400 `PASSWORD_RESET_INVALID`, sem dizer
     qual. O uso é marcado só se o pedido ainda estiver aberto, então dois envios do mesmo link ao
     mesmo tempo não trocam a senha duas vezes.
   - A troca entra na auditoria pelo mesmo evento da troca de senha (`identity.user.password-changed`).
4. **`APP_URL`** é o endereço do frontend nos links dos emails, obrigatório em https em produção.

## Alternativas consideradas

- **API HTTP de um provedor específico:** mais recursos (rastreio de entrega, templates), mas prende
  o código a um fornecedor; SMTP cobre o que o MVP precisa e funciona com todos.
- **Fila do BullMQ para o envio:** daria nova tentativa automática, mas o link do convite já volta
  na tela, e um pedido de recuperação que falhe é refeito pela própria pessoa. Fica para quando o
  volume de email pedir.
- **Recuperação por link gerado pela administração:** descartada no ADR-0025, pelo mesmo motivo.

## Consequências

- Envio de email novo passa por `MAIL_SENDER`, nunca pelo `nodemailer` direto, e o texto entra
  escapado no HTML.
- Os E2E sobem uma caixa SMTP própria (`apps/api/test/e2e/support/mail-sink.mjs`) junto da API e
  seguem os links dos emails, sem provedor de verdade.
- Em desenvolvimento, `docker compose --profile mail up -d` sobe o Mailpit para ver os emails.
- Produção sem `SMTP_HOST` funciona como antes (convite pelo link na tela), mas sem recuperação de
  acesso; a API avisa no log ao subir.
