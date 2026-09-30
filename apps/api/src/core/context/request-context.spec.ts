import { describe, expect, it } from 'vitest';
import { RequestContext } from './request-context';
import { RequestContextMiddleware } from './request-context.middleware';

describe('RequestContext', () => {
  it('guarda requisição e ator na mesma cadeia assíncrona', async () => {
    const seen = await RequestContext.run({ requestId: 'req-1' }, async () => {
      RequestContext.setActor('user-1', 'tenant-1');
      await Promise.resolve();
      return RequestContext.current();
    });

    expect(seen).toEqual({ requestId: 'req-1', userId: 'user-1', tenantId: 'tenant-1' });
  });

  it('fora de uma requisição não há contexto, e setActor não quebra', () => {
    RequestContext.setActor('user-1', 'tenant-1');

    expect(RequestContext.current()).toBeUndefined();
  });

  it('o middleware reaproveita o request id do log e gera um quando falta', () => {
    const middleware = new RequestContextMiddleware();
    const ids: (string | undefined)[] = [];

    middleware.use({ id: 'do-pino' } as never, {} as never, () => {
      ids.push(RequestContext.current()?.requestId);
    });
    middleware.use({} as never, {} as never, () => {
      ids.push(RequestContext.current()?.requestId);
    });

    expect(ids[0]).toBe('do-pino');
    expect(ids[1]).toMatch(/^[0-9a-f-]{36}$/);
  });
});
