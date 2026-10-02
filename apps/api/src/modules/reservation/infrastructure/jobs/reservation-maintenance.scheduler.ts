import { InjectQueue } from '@nestjs/bullmq';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import type { EnvironmentVariables } from '../../../../core/config/env.validation';
import { QUEUES } from '../../../../core/queues/queue-names';
import { ReservationMaintenanceProcessor } from './reservation-maintenance.processor';
import { RESERVATION_MAINTENANCE_JOBS } from './reservation-maintenance.jobs';

const RETRY_MS = 30_000;

// Agenda expiração e conclusão como job scheduler do BullMQ: um só agendamento por nome, mesmo com
// várias instâncias da API, e sem travar o boot quando o Redis está fora (ADR-0015).
@Injectable()
export class ReservationMaintenanceScheduler
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(ReservationMaintenanceScheduler.name);
  private retryTimer?: NodeJS.Timeout;

  constructor(
    @InjectQueue(QUEUES.reservationMaintenance) private readonly queue: Queue,
    private readonly processor: ReservationMaintenanceProcessor,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.config.get('JOBS_ENABLED', { infer: true })) {
      this.logger.log('Jobs disabled by JOBS_ENABLED');
      return;
    }
    void this.processor.worker.run().catch((error: unknown) => {
      this.logger.error({ err: error }, 'Reservation maintenance worker stopped');
    });
    this.processor.watchConnection();
    void this.registerSchedulers();
  }

  onApplicationShutdown(): void {
    clearTimeout(this.retryTimer);
  }

  private async registerSchedulers(): Promise<void> {
    const every = this.config.get('RESERVATION_MAINTENANCE_INTERVAL_MS', { infer: true });
    try {
      for (const name of Object.values(RESERVATION_MAINTENANCE_JOBS)) {
        await this.queue.upsertJobScheduler(name, { every }, { name });
      }
      this.logger.log(`Reservation maintenance scheduled every ${every}ms`);
    } catch (error) {
      this.logger.warn({ err: error }, 'Could not schedule reservation maintenance; retrying');
      this.retryTimer = setTimeout(() => void this.registerSchedulers(), RETRY_MS);
      this.retryTimer.unref();
    }
  }
}
