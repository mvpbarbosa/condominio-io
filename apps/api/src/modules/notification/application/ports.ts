import type { Page, PageRequest } from '../../../core/pagination/page';
import type { Notification, NotificationType } from '../domain/notification';

export const NOTIFICATION_REPOSITORY = Symbol('NotificationRepository');
export const RECIPIENT_DIRECTORY = Symbol('RecipientDirectory');
export const NOTIFICATION_DISPATCHER = Symbol('NotificationDispatcher');

export interface NotificationRepository {
  findPageForUser(
    userId: string,
    filter: { unreadOnly: boolean },
    page: PageRequest,
  ): Promise<Page<Notification>>;
  findByIdForUser(id: string, userId: string): Promise<Notification | null>;
  save(notification: Notification): Promise<void>;
  // Ignora as que já existem para o mesmo usuário e evento de origem; devolve quantas criou.
  createIgnoringDuplicates(notifications: Notification[]): Promise<number>;
  markAllRead(userId: string, now: Date): Promise<number>;
  markReadBySource(userId: string, sourceKeys: string[], now: Date): Promise<number>;
}

export interface NotificationSource {
  type: NotificationType;
  // Id do recurso que originou o evento: comunicado, reserva ou pedido.
  resourceId: string;
  condominiumId: string;
}

export interface Recipients {
  tenantId: string;
  userIds: string[];
}

// Quem recebe cada tipo de notificação. Lê o estado atual dos outros contextos no momento em que o
// job roda, e é isso que congela os destinatários (ADR-0017).
export interface RecipientDirectory {
  recipientsFor(source: NotificationSource): Promise<Recipients | null>;
}

// Entrega o evento para a fila de distribuição sem segurar a requisição que o originou.
export interface NotificationDispatcher {
  dispatch(source: NotificationSource): void;
}
