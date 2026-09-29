import type { Attributes } from '@opentelemetry/api';
import type { ExportResult } from '@opentelemetry/core';
import type { ReadableSpan, SpanExporter } from '@opentelemetry/sdk-trace-base';
import { describe, expect, it, vi } from 'vitest';
import { SanitizingSpanExporter, sanitizeSpanAttributes } from './sanitizing-span-exporter';

function span(attributes: Attributes): ReadableSpan {
  return { attributes } as ReadableSpan;
}

describe('sanitizeSpanAttributes', () => {
  it('redige o token do convite em todos os atributos de path', () => {
    const attributes: Attributes = {
      'http.target': '/api/v1/invitations/token-secreto/accept',
      'http.url': 'http://api.local/api/v1/invitations/token-secreto/accept',
      'url.path': '/api/v1/invitations/token-secreto/accept',
      'url.full': 'http://api.local/api/v1/invitations/token-secreto/accept',
    };

    sanitizeSpanAttributes(attributes);

    expect(JSON.stringify(attributes)).not.toContain('token-secreto');
    expect(attributes['url.path']).toBe('/api/v1/invitations/[REDACTED]/accept');
    expect(attributes['url.full']).toBe('http://api.local/api/v1/invitations/[REDACTED]/accept');
  });

  it('descarta query string e mantém o template da rota', () => {
    const attributes: Attributes = {
      'http.route': '/api/v1/invitations/:token/accept',
      'url.path': '/api/v1/reservations',
      'url.query': 'token=segredo&page=2',
    };

    sanitizeSpanAttributes(attributes);

    expect(attributes['url.query']).toBe('');
    expect(attributes['http.route']).toBe('/api/v1/invitations/:token/accept');
    expect(attributes['url.path']).toBe('/api/v1/reservations');
  });

  it('ignora atributo ausente ou não textual', () => {
    const attributes: Attributes = { 'http.status_code': 200 };

    expect(() => sanitizeSpanAttributes(attributes)).not.toThrow();
    expect(attributes).toEqual({ 'http.status_code': 200 });
  });
});

describe('SanitizingSpanExporter', () => {
  it('sanitiza antes de delegar ao exportador real', () => {
    const innerExport = vi.fn(
      (_spans: ReadableSpan[], callback: (result: ExportResult) => void) => {
        callback({ code: 0 });
      },
    );
    const inner: SpanExporter = {
      export: innerExport,
      shutdown: () => Promise.resolve(),
      forceFlush: () => Promise.resolve(),
    };
    const exporter = new SanitizingSpanExporter(inner);
    const exported = span({ 'url.path': '/api/v1/invitations/abc/accept' });

    exporter.export([exported], () => undefined);

    expect(exported.attributes['url.path']).toBe('/api/v1/invitations/[REDACTED]/accept');
    expect(innerExport).toHaveBeenCalledOnce();
  });

  it('repassa shutdown e forceFlush', async () => {
    const innerShutdown = vi.fn(() => Promise.resolve());
    const inner: SpanExporter = {
      export: () => undefined,
      shutdown: innerShutdown,
    };
    const exporter = new SanitizingSpanExporter(inner);

    await exporter.shutdown();
    await expect(exporter.forceFlush()).resolves.toBeUndefined();
    expect(innerShutdown).toHaveBeenCalledOnce();
  });
});
