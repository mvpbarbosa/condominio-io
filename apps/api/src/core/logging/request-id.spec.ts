import { describe, expect, it } from 'vitest';
import { resolveRequestId } from './request-id';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('resolveRequestId', () => {
  it('reaproveita um id recebido válido', () => {
    expect(resolveRequestId('req_abc-123.v1')).toBe('req_abc-123.v1');
  });

  it('usa o primeiro valor quando o header vem repetido', () => {
    expect(resolveRequestId(['req-1', 'req-2'])).toBe('req-1');
  });

  it('gera um UUID quando o header está ausente', () => {
    expect(resolveRequestId(undefined)).toMatch(UUID);
  });

  it.each(['', 'a'.repeat(65), 'req 123', 'req\ninjected', '{"level":"fatal"}'])(
    'descarta id inválido %j e gera um novo',
    (incoming) => {
      expect(resolveRequestId(incoming)).toMatch(UUID);
    },
  );
});
