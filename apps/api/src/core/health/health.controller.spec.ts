import type { HealthCheckService, PrismaHealthIndicator } from '@nestjs/terminus';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../database/prisma.service';
import { HealthController } from './health.controller';
import type { QueueHealthIndicator } from './queue.health';
import type { RedisHealthIndicator } from './redis.health';

type Check = () => Promise<Record<string, { status: string }>>;

function createController() {
  const health = {
    check: vi.fn(async (checks: Check[]) => {
      const results = await Promise.all(checks.map((check) => check()));
      return { status: 'ok', info: Object.assign({}, ...results) as unknown };
    }),
  };
  const prismaHealth = {
    pingCheck: vi.fn().mockResolvedValue({ database: { status: 'up' } }),
  };
  const redisHealth = { isHealthy: vi.fn().mockResolvedValue({ redis: { status: 'up' } }) };
  const queueHealth = { isHealthy: vi.fn().mockResolvedValue({ queues: { status: 'up' } }) };
  const prisma = {};

  const controller = new HealthController(
    health as unknown as HealthCheckService,
    prismaHealth as unknown as PrismaHealthIndicator,
    prisma as PrismaService,
    redisHealth as unknown as RedisHealthIndicator,
    queueHealth as unknown as QueueHealthIndicator,
  );
  return { controller, health, prismaHealth, redisHealth, queueHealth, prisma };
}

describe('HealthController', () => {
  it('responde status ok no liveness sem consultar dependências', () => {
    const { controller, health } = createController();

    expect(controller.live()).toEqual({ status: 'ok' });
    expect(health.check).not.toHaveBeenCalled();
  });

  it('verifica Postgres, Redis e filas no readiness', async () => {
    const { controller, prismaHealth, redisHealth, queueHealth, prisma } = createController();

    await expect(controller.ready()).resolves.toEqual({
      status: 'ok',
      info: { database: { status: 'up' }, redis: { status: 'up' }, queues: { status: 'up' } },
    });
    expect(prismaHealth.pingCheck).toHaveBeenCalledWith('database', prisma, { timeout: 3000 });
    expect(redisHealth.isHealthy).toHaveBeenCalledWith('redis', 3000);
    expect(queueHealth.isHealthy).toHaveBeenCalledWith('queues', 3000);
  });
});
