import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Job } from 'bullmq';
import type { EnvironmentVariables } from '../../../core/config/env.validation';
import { RequestContext } from '../../../core/context/request-context';
import { ConnectionStateLogger } from '../../../core/queues/connection-state-logger';
import { QUEUES } from '../../../core/queues/queue-names';
import { FanOutNotificationUseCase } from '../application/notification.use-cases';
import type { NotificationSource } from '../application/ports';
import { FAN_OUT_JOB } from './bull-notification.dispatcher';

// autorun desligado para respeitar JOBS_ENABLED, como o worker de reservas (ADR-0015).
@Processor(QUEUES.notifications, { autorun: false })
export class NotificationsProcessor extends WorkerHost implements OnApplicationBootstrap {
  private readonly logger = new Logger(NotificationsProcessor.name);
  private readonly connection = new ConnectionStateLogger(this.logger, 'Notification worker');

  constructor(
    private readonly fanOut: FanOutNotificationUseCase,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {
    super();
  }

  onApplicationBootstrap(): void {
    if (!this.config.get('JOBS_ENABLED', { infer: true })) return;
    void this.worker.run().catch((error: unknown) => {
      this.logger.error({ err: error }, 'Notification worker stopped');
    });
    this.connection.watch(this.worker.backend.client);
  }

  async process(job: Job<NotificationSource>): Promise<{ created: number }> {
    if (job.name !== FAN_OUT_JOB) {
      throw new Error(`Unknown notification job: ${job.name}`);
    }
    const created = await RequestContext.run(
      { requestId: `job:${job.name}:${job.id ?? 'sem-id'}` },
      () => this.fanOut.execute(job.data),
    );
    return { created };
  }

  // Sem este listener, erro de conexão do worker derruba o processo.
  @OnWorkerEvent('error')
  onError(error: NodeJS.ErrnoException): void {
    this.connection.down(error);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error): void {
    this.logger.error({ err: error, job: job?.name }, 'Notification job failed');
  }
}
