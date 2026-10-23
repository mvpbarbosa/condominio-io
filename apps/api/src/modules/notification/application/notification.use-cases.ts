import { Inject, Injectable } from '@nestjs/common';
import type { Page, PageRequest } from '../../../core/pagination/page';
import { CLOCK, type Clock } from '../../identity/application/ports/clock';
import { Notification, NotificationType } from '../domain/notification';
import { NotificationNotFoundError } from '../domain/errors';
import {
  NOTIFICATION_REPOSITORY,
  type NotificationRepository,
  type NotificationSource,
  RECIPIENT_DIRECTORY,
  type RecipientDirectory,
} from './ports';

export function sourceKeyOf(source: NotificationSource): string {
  return `${source.type}:${source.resourceId}`;
}

// Chamado pelo worker da fila. Idempotente: o índice único [user, sourceKey] descarta a segunda
// gravação do mesmo evento, então retry e reprocessamento não duplicam notificação.
@Injectable()
export class FanOutNotificationUseCase {
  constructor(
    @Inject(NOTIFICATION_REPOSITORY) private readonly notifications: NotificationRepository,
    @Inject(RECIPIENT_DIRECTORY) private readonly recipients: RecipientDirectory,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(source: NotificationSource): Promise<number> {
    const resolved = await this.recipients.recipientsFor(source);
    if (!resolved || resolved.userIds.length === 0) return 0;

    const now = this.clock.now();
    const sourceKey = sourceKeyOf(source);
    return this.notifications.createIgnoringDuplicates(
      [...new Set(resolved.userIds)].map((userId) =>
        Notification.create({
          tenantId: resolved.tenantId,
          userId,
          type: source.type,
          payload: { resourceId: source.resourceId, condominiumId: source.condominiumId },
          sourceKey,
          now,
        }),
      ),
    );
  }
}

@Injectable()
export class ListMyNotificationsUseCase {
  constructor(
    @Inject(NOTIFICATION_REPOSITORY) private readonly notifications: NotificationRepository,
  ) {}

  execute(userId: string, unreadOnly: boolean, page: PageRequest): Promise<Page<Notification>> {
    return this.notifications.findPageForUser(userId, { unreadOnly }, page);
  }
}

@Injectable()
export class MarkNotificationReadUseCase {
  constructor(
    @Inject(NOTIFICATION_REPOSITORY) private readonly notifications: NotificationRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  // Notificação de outro usuário responde como inexistente.
  async execute(notificationId: string, userId: string): Promise<Notification> {
    const notification = await this.notifications.findByIdForUser(notificationId, userId);
    if (!notification) {
      throw new NotificationNotFoundError();
    }
    notification.markRead(this.clock.now());
    await this.notifications.save(notification);
    return notification;
  }
}

// Abrir o comunicado (ou outro recurso) pela tela dele também conta como ler a notificação. A
// chave de origem é de um tipo só, mas o mesmo id não se repete entre recursos.
@Injectable()
export class MarkResourceNotificationsReadUseCase {
  constructor(
    @Inject(NOTIFICATION_REPOSITORY) private readonly notifications: NotificationRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  execute(userId: string, resourceId: string): Promise<number> {
    const sourceKeys = Object.values(NotificationType).map((type) =>
      sourceKeyOf({ type, resourceId, condominiumId: '' }),
    );
    return this.notifications.markReadBySource(userId, sourceKeys, this.clock.now());
  }
}

@Injectable()
export class MarkAllNotificationsReadUseCase {
  constructor(
    @Inject(NOTIFICATION_REPOSITORY) private readonly notifications: NotificationRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  execute(userId: string): Promise<number> {
    return this.notifications.markAllRead(userId, this.clock.now());
  }
}
