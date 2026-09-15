---
name: condominio-domain-event
description: Use whenever adding a new Domain Event or a new consumer (notification, audit, etc.) for an existing event in Condomín.io. Ensures events are published after commit and consumed in a decoupled way.
---

# Adicionar um Domain Event no Condomín.io

## Quando criar um evento novo

Sempre que uma mudança de estado relevante do domínio precisa notificar outro módulo
sem acoplá-lo diretamente (ex.: `reservation` avisando `notification` e `audit`).
Ver lista atual em `docs/01-domain-model.md` §6
(`ReservationCreated`, `ReservationApproved`, `InvitationAccepted`, etc.).

## Passo a passo

1. Nomeie no passado (`XxxCreated`, `XxxApproved`, `XxxExpired`) — eventos descrevem
   um fato que já aconteceu.
2. Defina o payload em `module/domain/events/xxx.event.ts` com o mínimo necessário
   (IDs + dados que os consumidores realmente precisam, nunca a entidade inteira
   serializada, nunca dado sensível como CPF completo).
3. Publique o evento **depois do commit** da transação que gerou o fato — nunca
   dentro da mesma transação (se der rollback, o evento não pode ter sido emitido).
   Use outbox pattern ou hook pós-commit do NestJS/Prisma conforme já estabelecido no
   módulo.
4. Consumidores (ex. `notification`, `audit`) escutam via event bus in-process —
   nunca importam o Use Case do módulo emissor diretamente.
5. Se o evento deve gerar `AuditLog`: confirme que o consumidor de auditoria grava
   `actor, tenant, action, resource, resourceId, before, after, requestId, createdAt`
   (ver `docs/06-observability.md` / seção auditoria do domínio).
6. Se o evento deve notificar o usuário: o consumidor de notificação usa
   `NotificationStrategy`/`NotificationChannel` — o domínio nunca chama
   `EmailService`/`WhatsAppService` diretamente.
7. Teste unitário do Use Case emissor: confirme que o evento certo é publicado com o
   payload certo. Teste de integração do consumidor: confirme que ele reage
   corretamente e que reprocessar o mesmo evento não duplica efeito (idempotência).

## Nunca

- Nunca publique um evento antes do commit.
- Nunca faça um consumidor chamar de volta, de forma síncrona, um Use Case do módulo
  emissor (isso reintroduz acoplamento forte que o evento existe para evitar).
