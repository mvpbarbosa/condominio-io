import { describe, expect, it } from 'vitest';
import { bullConnectionOptions } from './redis-connection';

describe('bullConnectionOptions', () => {
  it('extrai host, porta, credenciais e banco da URL', () => {
    const options = bullConnectionOptions('redis://usuario:s%40nha@cache.local:6380/2');

    expect(options).toMatchObject({
      host: 'cache.local',
      port: 6380,
      username: 'usuario',
      password: 's@nha',
      db: 2,
    });
    expect(options.tls).toBeUndefined();
  });

  it('usa TLS em rediss e porta e banco padrão quando omitidos', () => {
    expect(bullConnectionOptions('rediss://cache.local')).toMatchObject({
      port: 6379,
      db: 0,
      tls: {},
    });
  });

  // O worker do BullMQ recusa conexão com limite de tentativas por comando.
  it('desliga o limite de tentativas por comando e faz backoff até 10 segundos', () => {
    const options = bullConnectionOptions('redis://localhost:6379');

    expect(options.maxRetriesPerRequest).toBeNull();
    expect(options.retryStrategy?.(1)).toBe(500);
    expect(options.retryStrategy?.(100)).toBe(10_000);
  });
});
