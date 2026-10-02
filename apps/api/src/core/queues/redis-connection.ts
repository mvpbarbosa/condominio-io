import { Redis, type RedisOptions } from 'ioredis';

const RETRY_CEILING_MS = 10_000;

// BullMQ exige maxRetriesPerRequest nulo nas conexões dos workers, por isso a fila não reaproveita
// o cliente compartilhado do Redis (ADR-0015).
export function bullConnectionOptions(redisUrl: string): RedisOptions {
  const url = new URL(redisUrl);
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: url.username ? decodeURIComponent(url.username) : undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
    db: url.pathname.length > 1 ? Number(url.pathname.slice(1)) : 0,
    tls: url.protocol === 'rediss:' ? {} : undefined,
    maxRetriesPerRequest: null,
    retryStrategy: (attempt: number) => Math.min(attempt * 500, RETRY_CEILING_MS),
  };
}

// Conexão dedicada das filas; o BullMQ duplica esta instância para as conexões bloqueantes dos
// workers.
export function bullConnection(redisUrl: string): Redis {
  return new Redis(bullConnectionOptions(redisUrl));
}
