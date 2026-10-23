# Condomín.io — Documento 08: Development Plan

Ordem de construção (não pular etapas — ver `CLAUDE.md` e agents):

```
Requisitos → Regras de negócio → Domain Model → Entities → Value Objects → Aggregates
→ Relationships/Cardinalities/Constraints/Indexes → ERD → Prisma Schema → Migrations
→ Module boundaries → Use Cases → Policies → Specifications → Repositories
→ Domain Events → API → Implementation → Unit Tests → Integration Tests → Playwright
→ Observability → CI/CD
```

## Fases

| Fase                          | Entregável                                                                                           | Depende de            |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------- |
| 0 — Discovery                 | Documentos 01-08 (este pacote)                                                                       | —                     |
| 1 — Foundation                | Monorepo, NestJS, Next.js, Docker, Postgres, Prisma, Redis, CI, health, logging, requestId, OpenAPI  | Fase 0                |
| 2 — Identity                  | User, Person, Auth, Invitation, Membership, Role, Permission + testes                                | Fase 1                |
| 3 — Condomínio                | Tenant, Condominium, Block, Unit + onboarding admin                                                  | Fase 2                |
| 4 — Pessoas                   | PersonUnit (OWNER/RESIDENT/TENANT/DEPENDENT), Request                                                | Fase 3                |
| 5 — Garagem                   | ParkingSpace, Vehicle                                                                                | Fase 4                |
| 6 — Espaços                   | Space, Schedule, Exception, Block + config admin                                                     | Fase 4                |
| 7 — Reservas                  | Reservation + Guest + VisitorVehicle + Policies/Specs + Events + Create/Approve/Reject/Cancel/Expire | Fase 6                |
| 8 — Jobs                      | BullMQ: ReservationExpirationJob, NotificationJob, InvitationJob + testes de idempotência            | Fase 7                |
| 9 — Comunicação               | Communication, Audience, Notification, Delivery (começar por 1 canal)                                | Fase 3                |
| 10 — Auditoria                | AuditLog integrado a eventos e operações admin                                                       | Fase 2+               |
| 11 — Observabilidade completa | Metrics, Tracing, Dashboards, Alerts                                                                 | contínuo desde Fase 1 |
| 12 — E2E                      | Suíte Playwright completa (todos os fluxos do Doc 06)                                                | Fases 2-10            |

## Definition of Done (por feature)

```
[ ] requisito documentado          [ ] unit tests
[ ] regra de negócio documentada   [ ] integration tests quando necessário
[ ] domínio definido               [ ] E2E quando fluxo for crítico
[ ] implementação concluída        [ ] logs adequados
[ ] validação (3 níveis: API/App/Domain) [ ] métricas quando relevantes
[ ] autorização                    [ ] tracing quando relevante
[ ] tratamento de erros            [ ] documentação API (OpenAPI)
[ ] migration                      [ ] revisão de segurança
[ ] code review                    [ ] CI passando
```

## Regra absoluta

Não modificar uma regra de negócio para facilitar implementação. Em caso de conflito
entre requisito, arquitetura, modelo de banco e implementação: **parar, explicar o
conflito, propor alternativas** — nunca decidir silenciosamente.

## Pendências conhecidas (do Doc 05 original)

Provedor de SMS/WhatsApp (o email sai por SMTP, com qualquer provedor, ADR-0028); cloud provider; retenção de dados; detalhes de cobrança
externa; planos e limites comerciais; roles padrão; matriz completa de permissões; regras
finais de reserva/cancelamento; estratégia de jobs/filas em detalhe; versionamento de API
além do `/v1`.
