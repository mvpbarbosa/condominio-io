---
name: condominio-use-case
description: Use whenever adding or modifying a Use Case (application-layer business operation) in the Condomín.io NestJS backend — e.g. "create reservation use case", "add approve request use case", "implement cancel reservation". Ensures the 3-level validation, authorization chain, transaction, domain event and test coverage are never skipped.
---

# Criar/alterar um Use Case no Condomín.io

Use este skill toda vez que for implementar uma operação de negócio nova
(`XxxUseCase`) no backend NestJS do Condomín.io.

## Passo a passo

1. **Confirme a regra de negócio primeiro.** Verifique `docs/01-domain-model.md`
   (Policies/Specifications) e `docs/04-api.md` (contrato do endpoint). Se a regra
   não estiver documentada, pare e trate como decisão de domínio pendente — não
   invente.
2. **Local do arquivo**: `module/application/use-cases/xxx.use-case.ts`.
3. **Assinatura**: recebe um `Command`/`Input` (DTO já validado na camada de
   apresentação, nunca o `Request` do HTTP), depende só de **interfaces** de
   repository (`application/ports`), nunca de Prisma diretamente.
4. **Estrutura interna obrigatória**:
   ```ts
   async execute(input: CreateReservationCommand): Promise<Reservation> {
     // 1. Application-level pre-conditions (existe, está ativo, etc.)
     // 2. Carregar aggregate root via repository
     // 3. Autorização: já deve ter passado no Guard, mas valide invariantes
     //    que dependem de dado carregado (ex.: unit pertence ao condomínio do user)
     // 4. Aplicar Policies/Specifications de domínio (nunca `if` solto)
     // 5. Persistir dentro de uma transação se envolve mais de uma tabela
     // 6. Publicar Domain Event DEPOIS do commit (outbox/hook pós-commit)
     // 7. Retornar o resultado (nunca a entidade Prisma crua — mapear para domínio)
   }
   ```
5. **Erros**: lance domain errors com `code` estável (ex. `RESERVATION_CONFLICT`),
   nunca `throw new Error("mensagem qualquer")`. O controller mapeia para HTTP status.
6. **Concorrência**: se a operação toca `Reservation`, lembre que a constraint do
   Postgres é a fonte final de verdade — capture erro de exclusion violation (`23P01`)
   e traduza para `RESERVATION_CONFLICT` (ver `apps/api/prisma/migrations_manual/001_reservation_no_overlap.sql`).
7. **Observabilidade**: adicione trace span, log estruturado (`event: "<aggregate>.<ação>"`)
   e métrica de negócio se aplicável — ver `docs/06-observability.md`. Nunca decidir
   fluxo com base em métrica.
8. **Teste unitário obrigatório**, no mesmo PR, cobrindo: caso feliz, cada regra de
   negócio violada individualmente, e a publicação do evento esperado. Use o padrão
   de nomes já usado em `docs/05-testing-strategy.md` (`✓ cria reserva`,
   `✓ rejeita espaço inativo`, etc.).

## Checklist rápido antes de considerar pronto

- [ ] Não depende de Prisma/NestJS diretamente na lógica de negócio
- [ ] Autorização e tenant isolation garantidos antes de chegar aqui (Guard) e
      reforçados aqui quando dependem de dado carregado
- [ ] Regras de negócio via Policy/Specification, não `if` solto
- [ ] Transação quando mais de uma tabela é afetada
- [ ] Domain Event publicado pós-commit
- [ ] Erro com `code` estável
- [ ] Teste unitário cobrindo caminho feliz + regras negativas + evento
