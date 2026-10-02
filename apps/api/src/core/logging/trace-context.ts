import { trace } from '@opentelemetry/api';
import type { SpanContext } from '@opentelemetry/api';

export interface TraceContext {
  traceId?: string;
  spanId?: string;
}

export function buildTraceContext(spanContext: SpanContext | undefined): TraceContext {
  if (!spanContext) return {};
  return { traceId: spanContext.traceId, spanId: spanContext.spanId };
}

export function activeTraceContext(): TraceContext {
  return buildTraceContext(trace.getActiveSpan()?.spanContext());
}
