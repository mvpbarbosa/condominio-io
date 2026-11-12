import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import {
  FanOutNotificationUseCase,
  ListMyNotificationsUseCase,
  MarkAllNotificationsReadUseCase,
  MarkNotificationReadUseCase,
  MarkResourceNotificationsReadUseCase,
} from './application/notification.use-cases';
import {
  NOTIFICATION_DISPATCHER,
  NOTIFICATION_REPOSITORY,
  RECIPIENT_DIRECTORY,
} from './application/ports';
import { BullNotificationDispatcher } from './infrastructure/bull-notification.dispatcher';
import { NotificationEventsListener } from './infrastructure/notification-events.listener';
import { NotificationsProcessor } from './infrastructure/notifications.processor';
import { PrismaNotificationRepository } from './infrastructure/prisma-notification.repository';
import { PrismaRecipientDirectory } from './infrastructure/prisma-recipient.directory';
import { NotificationsController } from './presentation/notifications.controller';

@Module({
  imports: [IdentityModule],
  controllers: [NotificationsController],
  providers: [
    FanOutNotificationUseCase,
    ListMyNotificationsUseCase,
    MarkNotificationReadUseCase,
    MarkAllNotificationsReadUseCase,
    MarkResourceNotificationsReadUseCase,
    NotificationEventsListener,
    NotificationsProcessor,
    { provide: NOTIFICATION_REPOSITORY, useClass: PrismaNotificationRepository },
    { provide: RECIPIENT_DIRECTORY, useClass: PrismaRecipientDirectory },
    { provide: NOTIFICATION_DISPATCHER, useClass: BullNotificationDispatcher },
  ],
})
export class NotificationModule {}
