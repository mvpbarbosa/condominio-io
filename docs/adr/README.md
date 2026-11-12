# Architecture Decision Records

Cada decisão técnica relevante do Condomín.io é registrada aqui, numerada e imutável.
Para mudar uma decisão, crie um ADR novo que substitui o anterior (e marque o antigo
como `Substituído por ADR-XXXX`).

| ADR                                                           | Título                                              | Status |
| ------------------------------------------------------------- | --------------------------------------------------- | ------ |
| [0001](0001-monorepo-e-stack.md)                              | Monorepo e versões da stack                         | Aceito |
| [0002](0002-estrategia-de-testes-e-hooks.md)                  | Estratégia de testes e git hooks                    | Aceito |
| [0003](0003-fluxo-git.md)                                     | Fluxo Git, branches e Pull Requests                 | Aceito |
| [0004](0004-convencoes-de-banco-e-prisma-7.md)                | Convenções de banco e adoção do Prisma 7            | Aceito |
| [0005](0005-plataforma-http.md)                               | Plataforma HTTP da API                              | Aceito |
| [0006](0006-telemetria-opentelemetry.md)                      | Telemetria com OpenTelemetry                        | Aceito |
| [0007](0007-dominio-identity.md)                              | Base de domínio e modelagem do identity             | Aceito |
| [0008](0008-autenticacao-e-sessao.md)                         | Autenticação e sessão                               | Aceito |
| [0009](0009-rbac-e-contexto-de-condominio.md)                 | RBAC, contexto de condomínio e papéis de plataforma | Aceito |
| [0010](0010-convites-eventos-e-transacoes.md)                 | Convites, eventos de domínio e transações           | Aceito |
| [0011](0011-modulo-condominio-e-paginacao.md)                 | Módulo de condomínio, onboarding e paginação        | Aceito |
| [0012](0012-pessoas-vinculos-e-pedidos.md)                    | Pessoas, vínculos com unidade e pedidos             | Aceito |
| [0013](0013-espacos-fuso-e-disponibilidade.md)                | Espaços, fuso do condomínio e disponibilidade       | Aceito |
| [0014](0014-reservas-policies-e-concorrencia.md)              | Reservas, policies e concorrência                   | Aceito |
| [0015](0015-jobs-e-filas-bullmq.md)                           | Jobs e filas com BullMQ                             | Aceito |
| [0016](0016-comunicados-e-publico-alvo.md)                    | Comunicados e público-alvo                          | Aceito |
| [0017](0017-notificacoes-no-app.md)                           | Notificações no app                                 | Aceito |
| [0018](0018-trava-por-espaco-nas-gravacoes-de-reserva.md)     | Trava por espaço nas gravações de reserva           | Aceito |
| [0019](0019-auditoria-por-eventos.md)                         | Auditoria por eventos e contexto da requisição      | Aceito |
| [0020](0020-membros-e-capacidade-administrativa.md)           | Membros e capacidade administrativa                 | Aceito |
| [0021](0021-plataforma-tenants-planos-e-assinaturas.md)       | Plataforma: tenants, planos e assinaturas           | Aceito |
| [0022](0022-garagem-vagas-e-veiculos.md)                      | Garagem: vagas e veículos                           | Aceito |
| [0023](0023-frontend-nextjs-e-sessao-no-servidor.md)          | Frontend Next.js com a sessão no servidor           | Aceito |
| [0024](0024-primeiro-admin-da-plataforma.md)                  | Primeiro admin da plataforma por comando            | Aceito |
| [0025](0025-troca-de-senha-encerra-as-sessoes.md)             | Troca de senha encerra todas as sessões             | Aceito |
| [0026](0026-feedback-de-tela-erros-mascaras-e-avisos.md)      | Feedback de tela: erros, máscaras e avisos          | Aceito |
| [0027](0027-csp-com-nonce-e-limites-do-bff.md)                | CSP com nonce nas páginas e limites do BFF          | Aceito |
| [0028](0028-email-por-smtp-e-recuperacao-de-acesso.md)        | Email por SMTP e recuperação de acesso              | Aceito |
| [0029](0029-unidade-em-bloco-e-estrutura-em-lote.md)          | Unidade em bloco e estrutura criada em lote         | Aceito |
| [0030](0030-administrador-acima-do-sindico.md)                | O administrador tem mais permissões que o síndico   | Aceito |
| [0031](0031-cpf-obrigatorio-no-acesso-e-cadastro-unico.md)    | CPF obrigatório no acesso e cadastro único          | Aceito |
| [0032](0032-imagens-de-comunicado-em-base64.md)               | Imagens de comunicado em base64 no banco            | Aceito |
| [0033](0033-dia-inteiro-e-horario-que-passa-da-meia-noite.md) | Dia inteiro e horário que passa da meia-noite       | Aceito |
| [0034](0034-excluir-unidade-sem-historico.md)                 | Excluir só a unidade sem histórico                  | Aceito |
| [0035](0035-recuperacao-pela-administracao-e-email-local.md)  | Link de nova senha pela administração e email local | Aceito |

## Template

```markdown
# ADR-XXXX: <título>

- Status: Proposto | Aceito | Substituído por ADR-YYYY
- Data: AAAA-MM-DD

## Contexto

<o problema e as restrições>

## Decisão

<o que foi decidido>

## Alternativas consideradas

<opções descartadas e por quê>

## Consequências

<impactos positivos, negativos e o que passa a ser obrigatório>
```
