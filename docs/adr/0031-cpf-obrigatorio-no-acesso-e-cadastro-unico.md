# ADR-0031: CPF obrigatório em todo acesso e um cadastro só por pessoa

- Status: aceita
- Data: 2026-10-23
- Contexto: RN-007, ADR-0004, ADR-0010, ADR-0012, ADR-0020, `docs/04-api.md` (Convites e Pessoas)

## Contexto

O convite aceitava CPF opcional. Sem ele, o cadastro feito em Moradores e o convite feito em Convites
viravam duas pessoas diferentes, e o morador cadastrado podia acabar convidado com um papel de gestão
por engano, porque o convite era feito em outra tela, digitando tudo de novo. Além disso, o CPF de
quem já tinha acesso com outro email batia no índice único de `users.person_id` e a API respondia 500.

## Decisão

1. **Todo convite exige CPF válido**, inclusive o da plataforma para o primeiro administrador. Só o
   admin da plataforma, criado por comando (ADR-0024), fica sem CPF. O cadastro de morador sem acesso
   (dependente criança, por exemplo) continua com CPF opcional.
2. **O CPF decide a pessoa.** Convite com CPF já cadastrado no tenant usa essa pessoa (RN-007). Se ela
   já tem acesso, com qualquer email, o convite responde 409 `PERSON_ALREADY_HAS_ACCESS`. Reconvite
   de um acesso pendente usa a mesma pessoa: sem CPF ainda, ela passa a ter o informado; com outro,
   responde 409 `INVITATION_CPF_MISMATCH`, sem trocar o CPF de ninguém.
3. **Convite de morador sai do cadastro.** Em Moradores, quem tem `identity.invite` informa o email
   no cadastro, e o convite sai junto, sem papel, ligado à pessoa recém-cadastrada. O cadastro vale
   mesmo se o convite falhar; a tela diz o motivo e o convite pode ser refeito em Convites.
4. **Busca pelo CPF em Convites.** `POST /residents/lookup` com `{ cpf }` devolve quem tem vínculo
   aberto neste condomínio (nome, telefone e unidades); a tela completa o nome e mostra o cadastro
   encontrado. O CPF vai no corpo, e não na URL, para não ficar em log. Sem vínculo aberto neste
   condomínio, a resposta é 404 `RESIDENT_NOT_FOUND`, mesmo que a pessoa exista em outro condomínio
   do tenant. A rota exige `resident.create`, de quem já vê todos os moradores.
5. **Papel de gestão é confirmado.** Convidar com papel diferente de morador abre o modal de
   confirmação com o papel e, se houver, o cadastro encontrado.

## Alternativas consideradas

- **Busca por email:** o email só existe em quem já tem acesso ou convite; o cadastro de morador
  não tem email, então a busca não acharia justamente quem precisa de convite.
- **CPF na query string (`GET /residents?cpf=`):** fica em log de proxy, de servidor e no histórico
  do navegador.
- **Criar convite dentro de `POST /residents`:** juntaria dois contextos numa transação só e faria o
  cadastro falhar por causa do email; a tela encadeia as duas chamadas e mostra cada resultado.

## Consequências

- Os E2E geram CPF válido e diferente para cada convite (`support/cpf.ts`), já que o mesmo CPF liga
  o convite à pessoa existente.
- Acesso criado antes desta decisão, sem CPF, continua valendo; o CPF passa a ser pedido no próximo
  convite.
