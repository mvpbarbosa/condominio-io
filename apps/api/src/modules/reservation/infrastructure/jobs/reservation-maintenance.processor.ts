import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { ConnectionStateLogger } from '../../../../core/queues/connection-state-logger';
import { QUEUES } from '../../../../core/queues/queue-names';
import {
  CompleteReservationsUseCase,
  ExpireReservationsUseCase,
} from '../../application/use-cases/manage-reservation.use-cases';
import { RESERVATION_MAINTENANCE_JOBS } from './reservation-maintenance.jobs';

export interface MaintenanceResult {
  expired?: number;
  completed?: number;
}

// autorun desligado: quem liga o worker é o scheduler, que respeita JOBS_ENABLED.
@Processor(QUEUES.reservationMaintenance, { autorun: false })
export class ReservationMaintenanceProcessor extends WorkerHost {
  private readonly logger = new Logger(ReservationMaintenanceProcessor.name);
  private readonly connection = new ConnectionStateLogger(this.logger, 'Worker');

  constructor(
    private readonly expireReservations: ExpireReservationsUseCase,
    private readonly completeReservations: CompleteReservationsUseCase,
  ) {
    super();
  }

  async process(job: Job): Promise<MaintenanceResult> {
    switch (job.name) {
      case RESERVATION_MAINTENANCE_JOBS.expirePending:
        return { expired: await this.expireReservations.execute() };
      case RESERVATION_MAINTENANCE_JOBS.completeFinished:
        return { completed: await this.completeReservations.execute() };
      default:
        throw new Error(`Unknown reservation maintenance job: ${job.name}`);
    }
  }

  // Sem este listener, erro de conexão do worker derruba o processo.
  @OnWorkerEvent('error')
  onError(error: NodeJS.ErrnoException): void {
    this.connection.down(error);
  }

  watchConnection(): void {
    this.connection.watch(this.worker.backend.client);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error): void {
    this.logger.error({ err: error, job: job?.name }, 'Reservation maintenance job failed');
  }
}
