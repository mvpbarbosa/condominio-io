# Condomín.io — Documento 08: Workflow de Engenharia

Decisão registrada em [ADR-0003](adr/0003-fluxo-git.md) e [ADR-0002](adr/0002-estrategia-de-testes-e-hooks.md).

## Branches

```
master ◄── PR (release) ── dev ◄── PR ── feat/xxx
                                  ◄── PR ── fix/yyy
```

| Branch                  | Papel               | Como recebe código                 |
| ----------------------- | ------------------- | ---------------------------------- |
| `master`                | Código liberado     | Somente PR vindo de `dev`          |
| `dev`                   | Integração contínua | Somente PR de branches de trabalho |
| `<prefixo>/<descricao>` | Uma implementação   | Commits locais                     |

Branches de trabalho sempre saem da `dev` atualizada:

```bash
git switch dev
git pull
git switch -c feat/reservation-approval
```

### Nome da branch

`<prefixo>/<descricao-em-kebab-case>`, com prefixos:
`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`, `build`, `perf`, `style`, `revert`.

Exemplos: `feat/identity-auth`, `fix/tenant-guard-idor`, `docs/api-error-codes`.

## Commits (Conventional Commits)

```
<tipo>(<escopo opcional>): <descrição no imperativo>

<corpo opcional: o porquê da mudança>
```

- Tipos aceitos: os mesmos prefixos de branch.
- Escopo em kebab-case, normalmente o módulo: `feat(reservation): ...`, `fix(identity): ...`.
- Mudança incompatível: `feat(api)!: ...` e rodapé `BREAKING CHANGE: ...`.
- **Proibido** qualquer autoria ou co-autoria de IA (`Co-Authored-By: Claude`,
  "Generated with Claude Code"). O commitlint rejeita a mensagem.

## Git hooks (Husky)

| Hook         | Executa                                                                                                          | Por quê                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `pre-commit` | validação da branch → lint-staged (ESLint + Prettier nos arquivos staged) → typecheck → testes unitários → build | Nada entra no histórico sem compilar e sem os testes rápidos passando            |
| `commit-msg` | commitlint                                                                                                       | Mensagens semânticas e sem atribuição de IA                                      |
| `pre-push`   | validação de push → testes de integração → testes E2E                                                            | Camadas mais lentas (precisam de Docker) rodam antes de o código sair da máquina |

Regras aplicadas pelos scripts em `scripts/git/`:

- Commit direto em `master`/`dev` é bloqueado (única exceção: o commit inicial do repositório).
- Push para `master`/`dev` só é aceito para **criar** a branch no remoto; atualização e
  remoção são bloqueadas — use PR.
- Nome de branch fora do padrão é bloqueado no commit e no push.

`--no-verify` não deve ser usado. Se um hook falha, corrija a causa.

## Pull Requests

1. Push da branch de trabalho e PR para `dev` (template em `.github/pull_request_template.md`).
2. Preencher: o que muda, por quê (RF/RN), como foi testado e o checklist da Definition of Done.
3. Documentação técnica atualizada no mesmo PR (docs/, ADR, CLAUDE.md, OpenAPI).
4. CI verde é obrigatório. O merge é feito após revisão.
   **Branch protection** ativa no GitHub para `master` e `dev`: PR obrigatório, os 5 checks do CI
   (Convenções, Quality, Integration, E2E, Security) precisam passar com a branch atualizada,
   conversas resolvidas, sem force-push e sem deleção. Admins podem contornar apenas em emergência.
5. Release: PR de `dev` para `master` (o CI rejeita PR para `master` vindo de outra branch).

## CI (GitHub Actions — `.github/workflows/ci.yml`)

Roda em todo PR e push para `dev`/`master`:

| Job         | Etapas                                                                                                      |
| ----------- | ----------------------------------------------------------------------------------------------------------- |
| Convenções  | origem do PR para master, nome da branch, commitlint no intervalo do PR                                     |
| Quality     | `npm ci` → format check → lint → typecheck → unit → build                                                   |
| Integration | Postgres 17 + Redis 7 como services → testes de integração                                                  |
| E2E         | Postgres 17 + Redis 7 como services → Playwright contra a API buildada (relatório anexado em caso de falha) |
| Security    | `npm audit --audit-level=high --omit=dev` + gitleaks                                                        |

## Documentação técnica

- Toda mudança de comportamento atualiza o doc correspondente (`01`–`09`) no mesmo PR.
- Toda decisão técnica relevante (versão, padrão, trade-off) vira um ADR em `docs/adr/`.
- Mudança de domínio atualiza `01-domain-model.md` e `02-erd.md` juntos.
