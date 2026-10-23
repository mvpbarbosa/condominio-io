import { describe, expect, it } from 'vitest';
import type { Page, PageRequest } from '../../core/pagination/page';
import { toPage } from '../../core/pagination/page';
import { FixedClock } from '../identity/application/use-cases/identity.fixtures';
import {
  FanOutNotificationUseCase,
  MarkNotificationReadUseCase,
  MarkResourceNotificationsReadUseCase,
  sourceKeyOf,
} from './application/notification.use-cases';
import type {
  NotificationDispatcher,
  NotificationRepository,
  NotificationSource,
  RecipientDirectory,
  Recipients,
} from './application/ports';
import { NotificationNotFoundError } from './domain/errors';
import { Notification, NotificationType } from './domain/notification';
import { NotificationEventsListener } from './infrastructure/notification-events.listener';

const NOW = new Date('2026-09-29T12:00:00Z');

class InMemoryNotificationRepository implements NotificationRepository {
  readonly items: Notification[] = [];

  findPageForUser(
    userId: string,
    _filter: unknown,
    page: PageRequest,
  ): Promise<Page<Notification>> {
    const mine = this.items.filter((item) => item.userId === userId);
    return Promise.resolve(toPage(mine, mine.length, page));
  }

  findByIdForUser(id: string, userId: string): Promise<Notification | null> {
    return Promise.resolve(
      this.items.find((item) => item.id === id && item.userId === userId) ?? null,
    );
  }

  save(): Promise<void> {
    return Promise.resolve();
  }

  // Simula o índice único [userId, sourceKey].
  createIgnoringDuplicates(notifications: Notification[]): Promise<number> {
    let created = 0;
    for (const notification of notifications) {
      const exists = this.items.some(
        (item) => item.userId === notification.userId && item.sourceKey === notification.sourceKey,
      );
      if (exists) continue;
      this.items.push(notification);
      created += 1;
    }
    return Promise.resolve(created);
  }

  markAllRead(): Promise<number> {
    return Promise.resolve(0);
  }

  markReadBySource(userId: string, sourceKeys: string[], now: Date): Promise<number> {
    const unread = this.items.filter(
      (item) => item.userId === userId && !item.isRead && sourceKeys.includes(item.sourceKey),
    );
    unread.forEach((item) => item.markRead(now));
    return Promise.resolve(unread.length);
  }
}

class FakeRecipients implements RecipientDirectory {
  constructor(private readonly result: Recipients | null) {}

  recipientsFor(): Promise<Recipients | null> {
    return Promise.resolve(this.result);
  }
}

class RecordingDispatcher implements NotificationDispatcher {
  readonly dispatched: NotificationSource[] = [];

  dispatch(source: NotificationSource): void {
    this.dispatched.push(source);
  }
}

const SOURCE: NotificationSource = {
  type: NotificationType.ReservationApproved,
  resourceId: 'reservation-1',
  condominiumId: 'cond-1',
};

describe('Notification', () => {
  it('marca como lida uma vez só, preservando a data da primeira leitura', () => {
    const notification = Notification.create({
      tenantId: 'tenant-1',
      userId: 'user-1',
      type: NotificationType.ReservationApproved,
      payload: { resourceId: 'reservation-1' },
      sourceKey: 'reservation.approved:reservation-1',
      now: NOW,
    });

    notification.markRead(NOW);
    notification.markRead(new Date('2026-10-01T00:00:00Z'));

    expect(notification.isRead).toBe(true);
    expect(notification.readAt).toEqual(NOW);
  });
});

describe('FanOutNotificationUseCase', () => {
  it('cria uma notificação por destinatário, com payload só de ids', async () => {
    const repository = new InMemoryNotificationRepository();
    const useCase = new FanOutNotificationUseCase(
      repository,
      new FakeRecipients({ tenantId: 'tenant-1', userIds: ['user-1', 'user-2', 'user-1'] }),
      new FixedClock(NOW),
    );

    expect(await useCase.execute(SOURCE)).toBe(2);
    expect(repository.items.map((item) => item.userId)).toEqual(['user-1', 'user-2']);
    expect(repository.items[0].payload).toEqual({
      resourceId: 'reservation-1',
      condominiumId: 'cond-1',
    });
    expect(repository.items[0].sourceKey).toBe(sourceKeyOf(SOURCE));
  });

  it('reprocessar o mesmo evento não duplica (retry da fila)', async () => {
    const repository = new InMemoryNotificationRepository();
    const useCase = new FanOutNotificationUseCase(
      repository,
      new FakeRecipients({ tenantId: 'tenant-1', userIds: ['user-1'] }),
      new FixedClock(NOW),
    );

    await useCase.execute(SOURCE);
    expect(await useCase.execute(SOURCE)).toBe(0);
    expect(repository.items).toHaveLength(1);
  });

  it('não faz nada quando o recurso sumiu ou não há destinatário', async () => {
    const repository = new InMemoryNotificationRepository();

    expect(
      await new FanOutNotificationUseCase(
        repository,
        new FakeRecipients(null),
        new FixedClock(NOW),
      ).execute(SOURCE),
    ).toBe(0);
    expect(repository.items).toHaveLength(0);
  });
});

describe('MarkNotificationReadUseCase', () => {
  it('notificação de outro usuário responde como inexistente', async () => {
    const repository = new InMemoryNotificationRepository();
    await repository.createIgnoringDuplicates([
      Notification.create({
        tenantId: 'tenant-1',
        userId: 'user-1',
        type: NotificationType.RequestReviewed,
        payload: {},
        sourceKey: 'people.request.reviewed:request-1',
        now: NOW,
      }),
    ]);
    const useCase = new MarkNotificationReadUseCase(repository, new FixedClock(NOW));

    await expect(useCase.execute(repository.items[0].id, 'user-2')).rejects.toBeInstanceOf(
      NotificationNotFoundError,
    );
    await expect(useCase.execute(repository.items[0].id, 'user-1')).resolves.toBeDefined();
  });
});

describe('MarkResourceNotificationsReadUseCase', () => {
  const notify = (userId: string, type: NotificationType, resourceId: string) =>
    Notification.create({
      tenantId: 'tenant-1',
      userId,
      type,
      payload: { resourceId, condominiumId: 'cond-1' },
      sourceKey: sourceKeyOf({ type, resourceId, condominiumId: 'cond-1' }),
      now: NOW,
    });

  it('abrir o recurso lê só as notificações dele e só as do próprio usuário', async () => {
    const repository = new InMemoryNotificationRepository();
    await repository.createIgnoringDuplicates([
      notify('user-1', NotificationType.CommunicationPublished, 'communication-1'),
      notify('user-1', NotificationType.CommunicationPublished, 'communication-2'),
      notify('user-2', NotificationType.CommunicationPublished, 'communication-1'),
      notify('user-1', NotificationType.ReservationPending, 'reservation-1'),
      notify('user-1', NotificationType.ReservationApproved, 'reservation-1'),
    ]);
    const useCase = new MarkResourceNotificationsReadUseCase(repository, new FixedClock(NOW));

    expect(await useCase.execute('user-1', 'communication-1')).toBe(1);
    expect(await useCase.execute('user-1', 'communication-1')).toBe(0);
    expect(await useCase.execute('user-1', 'reservation-1')).toBe(2);
    expect(repository.items.map((item) => item.isRead)).toEqual([true, false, false, true, true]);
  });
});

describe('NotificationEventsListener', () => {
  const reservation = { reservationId: 'reservation-1', condominiumId: 'cond-1' };

  it('reserva pendente avisa quem aprova; confirmada direto não gera aviso', () => {
    const dispatcher = new RecordingDispatcher();
    const listener = new NotificationEventsListener(dispatcher);

    listener.onReservationCreated({ ...reservation, status: 'PENDING' } as never);
    listener.onReservationCreated({ ...reservation, status: 'CONFIRMED' } as never);

    expect(dispatcher.dispatched).toEqual([
      {
        type: NotificationType.ReservationPending,
        resourceId: 'reservation-1',
        condominiumId: 'cond-1',
      },
    ]);
  });

  it('mudanças de estado da reserva vão para o solicitante (RN-057)', () => {
    const dispatcher = new RecordingDispatcher();
    const listener = new NotificationEventsListener(dispatcher);

    listener.onReservationApproved(reservation);
    listener.onReservationRejected(reservation);
    listener.onReservationCancelled(reservation);
    listener.onReservationExpired(reservation);

    expect(dispatcher.dispatched.map((source) => source.type)).toEqual([
      NotificationType.ReservationApproved,
      NotificationType.ReservationRejected,
      NotificationType.ReservationCancelled,
      NotificationType.ReservationExpired,
    ]);
  });

  it('comunicado publicado e pedidos viram fontes com o id do recurso', () => {
    const dispatcher = new RecordingDispatcher();
    const listener = new NotificationEventsListener(dispatcher);

    listener.onCommunicationPublished({
      communicationId: 'com-1',
      condominiumId: 'cond-1',
    } as never);
    listener.onRequestCreated({ requestId: 'req-1', condominiumId: 'cond-1' } as never);
    listener.onRequestReviewed({ requestId: 'req-1', condominiumId: 'cond-1' } as never);

    expect(dispatcher.dispatched.map((source) => [source.type, source.resourceId])).toEqual([
      [NotificationType.CommunicationPublished, 'com-1'],
      [NotificationType.RequestCreated, 'req-1'],
      [NotificationType.RequestReviewed, 'req-1'],
    ]);
  });
});
