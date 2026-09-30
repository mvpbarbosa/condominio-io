import { getQueueToken } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { HealthIndicatorResult, HealthIndicatorService } from '@nestjs/terminus';
import type { Queue } from 'bullmq';
import { ALL_QUEUES } from '../queues/queue-names';

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timed out after ${timeoutMs}ms`)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Readiness das filas (docs/04): a conexão de cada fila precisa estar pronta. O ping ao Redis já é
// feito pelo indicador de Redis; aqui vale o estado que o próprio cliente da fila reporta.
@Injectable()
export class QueueHealthIndicator {
  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    private readonly moduleRef: ModuleRef,
  ) {}

  async isHealthy(key: string, timeoutMs = 3000): Promise<HealthIndicatorResult> {
    const indicator = this.healthIndicatorService.check(key);
    try {
      await withTimeout(
        Promise.all(
          ALL_QUEUES.map(async (name) => {
            const queue = this.moduleRef.get<Queue>(getQueueToken(name), { strict: false });
            const client = await queue.backend.client;
            if (client.status !== 'ready') {
              throw new Error(`Queue ${name} is ${client.status}`);
            }
          }),
        ),
        timeoutMs,
      );
      return indicator.up();
    } catch {
      return indicator.down();
    }
  }
}
