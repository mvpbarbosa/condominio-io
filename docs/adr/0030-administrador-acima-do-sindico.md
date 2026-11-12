# ADR-0030: O administrador do cliente tem mais permissões que o síndico

- Status: aceita
- Data: 2026-10-23
- Contexto: RN-062, RN-065, ADR-0009, ADR-0020, ADR-0021, `identity/domain/permissions.ts`

## Contexto

Os papéis padrão de condomínio seguiam a leitura de que o síndico respondia por tudo e o
administrador cuidava só da operação: o síndico tinha todas as permissões do condomínio, e o
administrador ficava sem `role.manage`, `audit.read` e `condominium.manage`. A plataforma convidava
o primeiro síndico. Na operação real o cliente é a administração (a administradora, ou quem
contratou o produto), e é ela que decide quem faz o quê; o síndico, eleito e trocado em assembleia,
opera o condomínio. Com o síndico acima do administrador, a troca de síndico entregava ao novo a
gestão dos acessos de todo mundo, inclusive da própria administração.

## Decisão

1. **Administrador tem todas as permissões do condomínio** (`CONDOMINIUM_PERMISSION_KEYS`).
2. **Síndico tem tudo, menos `role.manage`.** Ele continua com estrutura, moradores, espaços,
   reservas, comunicados, convites de morador e auditoria, mas não atribui papel nem gere membros.
   RN-062 (síndico e administrador não são equivalentes) segue valendo, com o administrador acima.
3. **A plataforma convida o primeiro administrador** (`POST /platform/condominiums/:id/invitations`),
   e é ele quem convida o síndico com o papel. RN-065 passa a ser cumprida pelo administrador: o
   condomínio mantém ao menos um membro ativo com `role.manage`.
4. **Migração dos condomínios que já existem.** O papel padrão `administrador` recebe as permissões
   que faltavam. O `sindico` padrão perde `role.manage` só onde já há administrador ativo com usuário
   ativo; onde não há, o síndico continua com `role.manage` até a plataforma convidar o
   administrador, para o condomínio não ficar sem quem gere papéis. Papel criado pelo condomínio não
   é tocado.

## Alternativas consideradas

- **Síndico e administrador iguais:** volta a dar ao síndico o controle dos acessos da administração,
  que é justamente o problema.
- **Tirar também a auditoria do síndico:** o síndico responde pela gestão diante dos condôminos e
  precisa ver quem fez o quê; a auditoria só lê.
- **Tirar `role.manage` do síndico em todo condomínio na migração:** deixaria sem ninguém para gerir
  papéis os condomínios que só têm síndico, violando RN-065.

## Consequências

- O síndico não aparece mais com Membros e Papéis no menu; convida moradores, sem papel.
- Os E2E dão ao síndico de teste também o papel de administrador, porque os testes de papéis e
  membros precisam de `role.manage`; o teste de capacidade passa a falar do único administrador.
- A migração `20261023120000_administrador_acima_do_sindico` só altera `role_permissions` dos papéis
  padrão.
