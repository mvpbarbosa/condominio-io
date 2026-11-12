# ADR-0035: Link de nova senha enviado pela administração, e email local por padrão

- Status: aceita
- Data: 2026-11-12
- Contexto: ADR-0019, ADR-0025, ADR-0028, `docs/04-api.md` (Sessão e Membros), `docs/09-local-setup.md`

## Contexto

A recuperação de acesso por email existe desde o ADR-0028: "Esqueci minha senha" no login manda um
link de uso único. Na prática ela falhava em silêncio em dois lugares. Sem SMTP configurado, a tela
dizia que o email tinha sido enviado e nada chegava, inclusive no ambiente local, onde a caixa de
email (Mailpit) só subia com um perfil do Docker Compose que ninguém lembrava de ligar. E quando um
morador liga para a administração dizendo que não consegue entrar, a administração não tinha o que
fazer: o ADR-0025 descartou, com razão, o link de recuperação gerado pela administração, porque ela
passaria a ter acesso à conta de outra pessoa.

## Decisão

1. **A tela sabe se há email.** `GET /auth/password-reset` responde `{ available }`, que é falso
   quando o ambiente não envia email. "Esqueci minha senha" mostra o aviso em vez do formulário,
   em vez de prometer um link que não vai chegar. Se a API não responder, o formulário aparece.
2. **A administração dispara o mesmo email.** `POST /members/:id/password-reset` (`role.manage`)
   manda ao membro o mesmo link de "Esqueci minha senha", para o email do acesso dele. A
   administração não vê o link nem a senha, então a decisão do ADR-0025 continua de pé. Vale o mesmo
   limite de 3 links por conta por hora, e a resposta diz o que aconteceu (`SENT`, `EMAIL_DISABLED`
   ou `TOO_MANY_REQUESTS`). Só membro ativo com acesso ativo recebe: convidado entra pelo convite, e
   o resto responde 409 `PASSWORD_RESET_NOT_ALLOWED`. O envio vira
   `identity.membership.password-reset-sent` na auditoria.
3. **Um emissor só.** A geração do token, o limite por conta e o envio ficam em `PasswordResetIssuer`,
   usado pelo pedido da própria pessoa e pelo da administração.
4. **Email local por padrão.** O Mailpit sobe com o `docker compose up`, e o `.env.example` da API já
   aponta o SMTP para ele: no ambiente local, convites e links de senha aparecem em
   http://localhost:8025 sem configuração.

## Alternativas consideradas

- **A administração definir uma senha provisória:** daria a ela uma senha válida da conta de outra
  pessoa, o mesmo problema do link gerado na tela (ADR-0025).
- **Esconder "Esqueci minha senha" sem email:** a pessoa não saberia por que não há o caminho; o aviso
  explica e manda falar com a administração.

## Consequências

- Em produção, sem SMTP, a recuperação continua indisponível, agora de forma visível; configurar o
  provedor (ADR-0028) segue pendente do lado de quem opera.
- O botão "Enviar link de nova senha" aparece em Membros só para membro ativo, e a administração não
  manda para si mesma: para isso existe "Esqueci minha senha" e "Minha conta".
