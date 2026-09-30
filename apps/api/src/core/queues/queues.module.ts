import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfigService } from '../config/app-config';
import { ALL_QUEUES } from './queue-names';
import { QueueErrorReporter } from './queue-error-reporter';
import { bullConnection } from './redis-connection';

const queueRegistrations = BullModule.registerQueue(...ALL_QUEUES.map((name) => ({ name })));

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: AppConfigService) => ({
        connection: bullConnection(config.get('REDIS_URL', { infer: true })),
        // Job concluído não precisa ficar no Redis para sempre; falho fica mais para investigação.
        defaultJobOptions: {
          removeOnComplete: { count: 100 },
          removeOnFail: { count: 500 },
        },
      }),
    }),
    queueRegistrations,
  ],
  providers: [QueueErrorReporter],
  exports: [queueRegistrations],
})
export class QueuesModule {}
