---
name: condominio-module-scaffold
description: Use whenever creating a brand-new NestJS module (bounded context) for Condomín.io, e.g. "create the communication module", "scaffold the space module". Ensures the domain/application/infrastructure/presentation layering and module boundaries are followed from the start.
---

# Criar um módulo NestJS novo no Condomín.io

## Módulos já definidos (docs/03-architecture.md)

`identity`, `condominium`, `people`, `parking`, `space`, `reservation`,
`communication`, `notification`, `audit`, `platform`. Confirme que o módulo que você
vai criar realmente é um bounded context novo e não deveria ser parte de um desses.

## Estrutura a gerar

```
apps/api/src/modules/<module-name>/
├── domain/
│   ├── entities/
│   ├── value-objects/
│   ├── policies/
│   ├── specifications/
│   └── events/
├── application/
│   ├── use-cases/
│   ├── dto/
│   └── ports/            (interfaces de repository — ex. XxxRepository)
├── infrastructure/
│   ├── prisma/            (implementação concreta dos ports)
│   └── persistence-mappers/
├── presentation/
│   ├── controllers/
│   └── dto/
└── <module-name>.module.ts
```

## Regras ao gerar

1. `domain/` não importa `@nestjs/*` nem `@prisma/client` — zero exceção.
2. `<module-name>.module.ts` faz o binding do port de repository para a implementação
   Prisma via `useClass`, nunca instancia Prisma direto num Use Case.
3. Todo controller novo:
   - Prefixo `/api/v1/...` (ver `docs/04-api.md` para a rota exata já definida).
   - `Guard` de autenticação + membership + permission aplicado (nunca rota
     tenant-scoped sem guard).
   - DTOs com `class-validator`, resposta documentada em OpenAPI (`@ApiResponse` etc.).
4. Se o módulo depende de outro (ex. `reservation` depende de `space`), a dependência
   é declarada explicitamente no `imports` do `.module.ts` — nunca importe uma classe
   interna de outro módulo (`domain/`, `application/`) por fora do que ele exporta.
5. Comunicação com outros módulos preferencialmente por Domain Event (ver skill
   `condominio-domain-event`) quando não precisa de resposta síncrona.
6. Registre o novo módulo em `docs/03-architecture.md` (tabela de módulos) no mesmo
   commit.
7. Rode `condominio-use-case` para cada operação de negócio que o módulo expõe, e
   `condominio-prisma-migration` para o schema correspondente, antes de considerar o
   módulo pronto.
