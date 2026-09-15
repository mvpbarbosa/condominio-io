# ADR-0003: Fluxo Git, branches e Pull Requests

- Status: Aceito
- Data: 2026-09-15

## Contexto

O projeto precisa de histórico rastreável, revisão antes da integração e proteção das
branches principais desde o primeiro commit.

## Decisão

- `master`: código liberado. Recebe apenas PR vindo de `dev`.
- `dev`: criada a partir da `master` logo após a base do projeto; integra as implementações.
- Branches de trabalho saem da `dev` com prefixo semântico
  (`feat|fix|docs|refactor|test|chore|ci|build|perf|style|revert/<kebab-case>`) e voltam por PR.
- Commits seguem **Conventional Commits**, validados por commitlint.
- **Nenhum commit ou PR contém autoria ou co-autoria de IA.** A regra `no-ai-attribution`
  do commitlint rejeita `Co-Authored-By: Claude`/"Generated with Claude Code", e o
  `.claude/settings.json` do projeto desativa a atribuição automática do Claude Code.
- Proteções locais (`scripts/git/`): commit direto e push de atualização para `master`/`dev`
  são bloqueados; nomes de branch fora do padrão são bloqueados.
- Proteções no CI: commitlint no intervalo do PR, validação do nome da branch e bloqueio de
  PR para `master` que não venha de `dev`.

## Alternativas consideradas

- **Trunk-based (só `master`)**: mais simples, mas o fluxo pedido separa integração (`dev`)
  de release (`master`).
- **Git Flow completo (release/hotfix branches)**: overhead desnecessário para o MVP.

## Consequências

- Hooks locais podem ser contornados com `--no-verify`; recomenda-se também ativar
  _branch protection_ no GitHub para `master` e `dev` (PR obrigatório + checks do CI).
- Toda mudança chega à `dev` com descrição, checklist de Definition of Done e CI verde.
