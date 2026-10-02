import type { Attributes } from '@opentelemetry/api';
import type { ExportResult } from '@opentelemetry/core';
import type { ReadableSpan, SpanExporter } from '@opentelemetry/sdk-trace-base';
import { sanitizeUrl } from '../logging/log-sanitizer';

// Mesmo critério dos logs: path com segmento sensível redigido e query descartada. http.route não
// entra na lista porque o template da rota não carrega valor nenhum.
const SANITIZED_PATH_ATTRIBUTES = ['http.target', 'http.url', 'url.path', 'url.full'];
const DISCARDED_ATTRIBUTES = ['url.query'];

export function sanitizeSpanAttributes(attributes: Attributes): void {
  for (const key of SANITIZED_PATH_ATTRIBUTES) {
    const value = attributes[key];
    if (typeof value === 'string') {
      attributes[key] = sanitizeUrl(value);
    }
  }
  for (const key of DISCARDED_ATTRIBUTES) {
    if (typeof attributes[key] === 'string') {
      attributes[key] = '';
    }
  }
}

// A sanitização fica no exportador, e não em hook de instrumentação, porque cada instrumentação
// (http, express, nestjs) grava o path por conta própria.
export class SanitizingSpanExporter implements SpanExporter {
  constructor(private readonly inner: SpanExporter) {}

  export(spans: ReadableSpan[], resultCallback: (result: ExportResult) => void): void {
    for (const span of spans) {
      sanitizeSpanAttributes(span.attributes);
    }
    this.inner.export(spans, resultCallback);
  }

  shutdown(): Promise<void> {
    return this.inner.shutdown();
  }

  forceFlush(): Promise<void> {
    return this.inner.forceFlush?.() ?? Promise.resolve();
  }
}
