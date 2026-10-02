import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { QUEUES } from '../../../core/queues/queue-names';
import { sourceKeyOf } from '../application/notification.use-cases';
import type { NotificationDispatcher, NotificationSource } from '../application/ports';

export const FAN_OUT_JOB = 'fan-out';

// O listener de evento roda dentro da requisição que publicou; esperar o Redis aqui seguraria a
// resposta, então a entrega na fila não é aguardada. Perder o job num crash é aceito até existir
// outbox (ADR-0010, ADR-0017).
@Injectable()
export class BullNotificationDispatcher implements NotificationDispatcher {
  private readonly logger = new Logger(BullNotificationDispatcher.name);

  constructor(@InjectQueue(QUEUES.notifications) private readonly queue: Queue) {}

  dispatch(source: NotificationSource): void {
    void this.queue
      .add(FAN_OUT_JOB, source, {
        // O mesmo evento enfileirado duas vezes vira um job só enquanto o primeiro existir.
        jobId: sourceKeyOf(source).replaceAll(':', '_'),
        attempts: 5,
        backoff: { type: 'exponential', delay: 1000 },
      })
      .catch((error: unknown) => {
        this.logger.error({ err: error, type: source.type }, 'Could not enqueue notification');
      });
  }
}
