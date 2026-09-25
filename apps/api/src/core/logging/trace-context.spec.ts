import { describe, expect, it } from 'vitest';
import { activeTraceContext, buildTraceContext } from './trace-context';

describe('buildTraceContext', () => {
  it('expõe traceId e spanId do span ativo', () => {
    const context = buildTraceContext({
      traceId: '0af7651916cd43dd8448eb211c80319c',
      spanId: 'b7ad6b7169203331',
      traceFlags: 1,
    });

    expect(context).toEqual({
      traceId: '0af7651916cd43dd8448eb211c80319c',
      spanId: 'b7ad6b7169203331',
    });
  });

  it('retorna objeto vazio sem span ativo', () => {
    expect(buildTraceContext(undefined)).toEqual({});
  });
});

describe('activeTraceContext', () => {
  it('não quebra quando a telemetria está desligada', () => {
    expect(activeTraceContext()).toEqual({});
  });
});
