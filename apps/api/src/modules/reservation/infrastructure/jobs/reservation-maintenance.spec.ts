import type { ConfigService } from '@nestjs/config';
import type { Job, Queue } from 'bullmq';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnvironmentVariables } from '../../../../core/config/env.validation';
import type {
  CompleteReservationsUseCase,
  ExpireReservationsUseCase,
} from '../../application/use-cases/manage-reservation.use-cases';
import { RESERVATION_MAINTENANCE_JOBS } from './reservation-maintenance.jobs';
import { ReservationMaintenanceProcessor } from './reservation-maintenance.processor';
import { ReservationMaintenanceScheduler } from './reservation-maintenance.scheduler';

function processorWith(expired = 2, completed = 3) {
  const expire = { execute: vi.fn().mockResolvedValue(expired) };
  const complete = { execute: vi.fn().mockResolvedValue(completed) };
  const processor = new ReservationMaintenanceProcessor(
    expire as unknown as ExpireReservationsUseCase,
    complete as unknown as CompleteReservationsUseCase,
  );
  return { processor, expire, complete };
}

function job(name: string): Job {
  return { name } as Job;
}

describe('ReservationMaintenanceProcessor', () => {
  it('despacha cada job para o use case dele', async () => {
    const { processor, expire, complete } = processorWith();

    await expect(
      processor.process(job(RESERVATION_MAINTENANCE_JOBS.expirePending)),
    ).resolves.toEqual({ expired: 2 });
    await expect(
      processor.process(job(RESERVATION_MAINTENANCE_JOBS.completeFinished)),
    ).resolves.toEqual({ completed: 3 });
    expect(expire.execute).toHaveBeenCalledOnce();
    expect(complete.execute).toHaveBeenCalledOnce();
  });

  it('falha job desconhecido em vez de ignorá-lo', async () => {
    const { processor } = processorWith();

    await expect(processor.process(job('outro'))).rejects.toThrow(
      'Unknown reservation maintenance job',
    );
  });

  it('registra a indisponibilidade uma vez só por queda', () => {
    const { processor } = processorWith();
    const warn = vi
      .spyOn(Reflect.get(processor, 'logger') as { warn: (message: string) => void }, 'warn')
      .mockImplementation(() => undefined);
    const error = Object.assign(new Error('refused'), { code: 'ECONNREFUSED' });

    processor.onError(error);
    processor.onError(error);

    expect(warn).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith('Worker unavailable: ECONNREFUSED');
  });
});

describe('ReservationMaintenanceScheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function schedulerWith(options: { enabled: boolean; upsert?: ReturnType<typeof vi.fn> }) {
    const upsert = options.upsert ?? vi.fn().mockResolvedValue(undefined);
    const queue = { upsertJobScheduler: upsert } as unknown as Queue;
    const run = vi.fn().mockResolvedValue(undefined);
    const processor = {
      worker: { run },
      watchConnection: vi.fn(),
    } as unknown as ReservationMaintenanceProcessor;
    const config = {
      get: (key: string) =>
        key === 'JOBS_ENABLED'
          ? options.enabled
          : key === 'RESERVATION_MAINTENANCE_INTERVAL_MS'
            ? 5000
            : undefined,
    } as unknown as ConfigService<EnvironmentVariables, true>;
    const scheduler = new ReservationMaintenanceScheduler(queue, processor, config);
    vi.spyOn(Reflect.get(scheduler, 'logger') as { log: () => void }, 'log').mockImplementation(
      () => undefined,
    );
    vi.spyOn(Reflect.get(scheduler, 'logger') as { warn: () => void }, 'warn').mockImplementation(
      () => undefined,
    );
    return { scheduler, upsert, run };
  }

  it('não liga worker nem agenda nada com JOBS_ENABLED desligado', () => {
    const { scheduler, upsert, run } = schedulerWith({ enabled: false });

    scheduler.onApplicationBootstrap();

    expect(run).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('liga o worker e agenda os dois jobs no intervalo configurado', async () => {
    const { scheduler, upsert, run } = schedulerWith({ enabled: true });

    scheduler.onApplicationBootstrap();
    await vi.waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));

    expect(run).toHaveBeenCalledOnce();
    expect(upsert).toHaveBeenCalledWith(
      RESERVATION_MAINTENANCE_JOBS.expirePending,
      { every: 5000 },
      { name: RESERVATION_MAINTENANCE_JOBS.expirePending },
    );
    expect(upsert).toHaveBeenCalledWith(
      RESERVATION_MAINTENANCE_JOBS.completeFinished,
      { every: 5000 },
      { name: RESERVATION_MAINTENANCE_JOBS.completeFinished },
    );
  });

  it('tenta agendar de novo quando o Redis não responde, sem travar o boot', async () => {
    const upsert = vi
      .fn()
      .mockRejectedValueOnce(new Error('Connection is closed'))
      .mockResolvedValue(undefined);
    const { scheduler } = schedulerWith({ enabled: true, upsert });

    scheduler.onApplicationBootstrap();
    await vi.waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));

    await vi.advanceTimersByTimeAsync(30_000);
    await vi.waitFor(() => expect(upsert).toHaveBeenCalledTimes(3));
    scheduler.onApplicationShutdown();
  });
});
