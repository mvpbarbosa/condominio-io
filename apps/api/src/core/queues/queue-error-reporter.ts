import { getQueueToken } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { Queue } from 'bullmq';
import { ALL_QUEUES } from './queue-names';

// Evento error sem listener derruba o processo, e com o Redis fora a fila emite um por tentativa de
// reconexão. Registra uma linha por transição de estado, como o módulo de Redis faz.
@Injectable()
export class QueueErrorReporter implements OnModuleInit {
  private readonly logger = new Logger('Queues');

  constructor(private readonly moduleRef: ModuleRef) {}

  onModuleInit(): void {
    for (const name of ALL_QUEUES) {
      const queue = this.moduleRef.get<Queue>(getQueueToken(name), { strict: false });
      let unavailable = false;
      queue.on('error', (error: NodeJS.ErrnoException) => {
        if (unavailable) return;
        unavailable = true;
        this.logger.warn(
          `Queue ${name} unavailable: ${error.code ?? (error.message || error.name)}`,
        );
      });
      // O ready da fila só dispara na criação; o do cliente Redis dispara a cada reconexão.
      void queue.backend.client.then(
        (client) =>
          client.on('ready', () => {
            if (!unavailable) return;
            unavailable = false;
            this.logger.log(`Queue ${name} connection restored`);
          }),
        () => undefined,
      );
    }
  }
}
