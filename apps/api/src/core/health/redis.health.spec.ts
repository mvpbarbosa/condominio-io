import { HealthIndicatorService } from '@nestjs/terminus';
import { describe, expect, it, vi } from 'vitest';
import { RedisHealthIndicator } from './redis.health';

function indicatorWith(ping: () => Promise<string>): RedisHealthIndicator {
  return new RedisHealthIndicator(new HealthIndicatorService(), { ping: vi.fn(ping) });
}

describe('RedisHealthIndicator', () => {
  it('marca o Redis como up quando o PING responde', async () => {
    const indicator = indicatorWith(() => Promise.resolve('PONG'));

    await expect(indicator.isHealthy('redis')).resolves.toEqual({ redis: { status: 'up' } });
  });

  it('marca o Redis como down quando o PING falha', async () => {
    const indicator = indicatorWith(() => Promise.reject(new Error('ECONNREFUSED')));

    await expect(indicator.isHealthy('redis')).resolves.toEqual({ redis: { status: 'down' } });
  });

  it('marca o Redis como down quando o PING excede o timeout', async () => {
    const indicator = indicatorWith(() => new Promise<string>(() => undefined));

    await expect(indicator.isHealthy('redis', 10)).resolves.toEqual({
      redis: { status: 'down' },
    });
  });
});
