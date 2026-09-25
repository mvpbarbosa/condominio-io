# ADR-0006: Telemetria com OpenTelemetry

- Status: Aceito
- Data: 2026-09-25

## Contexto

docs/06 exige os três pilares de observabilidade desde o MVP. Os logs estruturados com
`requestId` entraram no ADR-0005; faltam traces ponta a ponta
(`Controller -> Use Case -> Database -> Queue`) e métricas técnicas. O provedor de nuvem e o
destino final dos dados ainda são pendências de docs/07, então a solução não pode depender de um
backend específico.

## Decisão

1. **SDK Node do OpenTelemetry iniciado antes do NestJS** (primeira instrução de `main.ts`), porque
   as instrumentações só aplicam patch em módulos carregados depois delas.
2. **Opt-in explícito**: a telemetria só liga com `OTEL_ENABLED=true` e um
   `OTEL_EXPORTER_OTLP_ENDPOINT` válido. A validação de ambiente rejeita a combinação incompleta, e
   sem o SDK a API segue funcionando normalmente (desenvolvimento, testes e CI rodam sem coletor).
3. **Protocolo OTLP sobre HTTP** para traces e métricas, que qualquer coletor compatível recebe
   (Jaeger, Grafana, Datadog, coletor da OpenTelemetry). Nenhum SDK proprietário no código.
4. **Instrumentação automática** de HTTP, Express, NestJS, Postgres (`pg`) e Redis (`ioredis`).
   A instrumentação de `fs` fica desligada por ruído, e as chamadas a `/health/*` não viram span,
   pelo mesmo motivo de não gerarem log de acesso.
5. **Consequências da instrumentação automática**, verificadas com o Jaeger local:
   - a requisição ignorada do health suprime também os spans filhos, então as consultas de
     Postgres e Redis feitas pelo readiness não viram trace. É o comportamento desejado: probes
     rodam a cada poucos segundos e poluiriam o trace.
   - a instrumentação do Redis só cria span dentro de um span pai (`requireParentSpan`), ou seja,
     dentro de uma requisição ou job instrumentado. A do Postgres cria span mesmo sem pai.
   - a instrumentação automática do pino fica desligada, porque injeta `trace_id`/`span_id` em
     snake_case e duplicaria os campos do mixin do projeto.
6. **Correlação com os logs**: cada linha de log emitida dentro de um span carrega `traceId` e
   `spanId`, ao lado do `requestId` que já existia.
7. **Métricas** exportadas periodicamente (`OTEL_METRICS_INTERVAL_MS`, padrão 60 s), por enquanto só
   as técnicas vindas da instrumentação automática. As métricas de negócio de docs/06
   (`reservations_created` e afins) entram junto com os use cases que as emitem.
8. **Local**: `docker-compose.yml` sobe um Jaeger all-in-one com OTLP habilitado, com UI em
   `http://localhost:16686`.

## Alternativas consideradas

- **Telemetria sempre ligada**: exportador sem coletor gera erro de conexão em loop em qualquer
  máquina sem infraestrutura, e os testes ficariam mais lentos sem ganho.
- **Instrumentação manual span a span**: mais controle, muito mais código e risco de esquecer
  camadas. Spans manuais entram só onde o automático não cobre (use cases e jobs).
- **Prometheus scrape em vez de OTLP para métricas**: exigiria expor endpoint próprio e fixar o
  formato antes de escolher o provedor.

## Consequências

- Amostragem fica no padrão do SDK (tudo). Em produção, ajustar por variável padrão do
  OpenTelemetry (`OTEL_TRACES_SAMPLER`, `OTEL_TRACES_SAMPLER_ARG`) quando o volume exigir.
- Todo use case relevante deve abrir um span dedicado e emitir a métrica de negócio
  correspondente, conforme docs/06.
- O desligamento do SDK acontece em `SIGTERM`/`SIGINT`, junto com os shutdown hooks do NestJS.
