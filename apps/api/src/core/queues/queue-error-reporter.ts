import { getQueueToken } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { Queue } from 'bullmq';
import { ConnectionStateLogger } from './connection-state-logger';
import { ALL_QUEUES } from './queue-names';

// Evento error sem listener derruba o processo, e com o Redis fora a fila emite um por tentativa de
// reconexão.
@Injectable()
export class QueueErrorReporter implements OnModuleInit {
  private readonly logger = new Logger('Queues');

  constructor(private readonly moduleRef: ModuleRef) {}

  onModuleInit(): void {
    for (const name of ALL_QUEUES) {
      const queue = this.moduleRef.get<Queue>(getQueueToken(name), { strict: false });
      const state = new ConnectionStateLogger(this.logger, `Queue ${name}`);
      queue.on('error', (error: NodeJS.ErrnoException) => state.down(error));
      state.watch(queue.backend.client);
    }
  }
}
