## O que muda

<!-- Resumo objetivo da mudança. -->

## Por quê

<!-- Requisito / regra de negócio (RF-xxx, RN-xxx) ou problema técnico que motivou. -->

## Como foi testado

- [ ] Unit (Vitest)
- [ ] Integration (Vitest + Postgres)
- [ ] E2E (Playwright)

## Definition of Done (docs/07-development-plan.md)

- [ ] Regra de negócio documentada / nenhuma regra alterada silenciosamente
- [ ] Validação nos 3 níveis (API / Application / Domain)
- [ ] Autorização e tenant isolation
- [ ] Tratamento de erros com `code` estável
- [ ] Migration (quando aplicável)
- [ ] Logs, métricas e tracing (quando relevante)
- [ ] OpenAPI atualizado (quando houver rota)
- [ ] Documentação técnica atualizada (docs/, ADR, CLAUDE.md)
- [ ] Revisão de segurança (auth, IDOR, dados pessoais)
