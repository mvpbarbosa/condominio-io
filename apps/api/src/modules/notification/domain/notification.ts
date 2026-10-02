import { randomUUID } from 'node:crypto';
import { Entity } from '../../../shared/domain/entity';

// Eventos que viram notificação no app (RN-056, RN-057). O nome é o mesmo do evento de domínio.
export enum NotificationType {
  CommunicationPublished = 'communication.published',
  ReservationPending = 'reservation.pending',
  ReservationApproved = 'reservation.approved',
  ReservationRejected = 'reservation.rejected',
  ReservationCancelled = 'reservation.cancelled',
  ReservationExpired = 'reservation.expired',
  RequestCreated = 'people.request.created',
  RequestReviewed = 'people.request.reviewed',
}

// Só ids e estado: nada de dado pessoal no payload (docs/06).
export type NotificationPayload = Record<string, string>;

export interface NotificationProps {
  tenantId: string;
  userId: string;
  type: NotificationType;
  payload: NotificationPayload;
  sourceKey: string;
  createdAt: Date;
  readAt?: Date;
}

export interface CreateNotificationInput {
  tenantId: string;
  userId: string;
  type: NotificationType;
  payload: NotificationPayload;
  sourceKey: string;
  now: Date;
}

export class Notification extends Entity {
  private constructor(
    id: string,
    private props: NotificationProps,
  ) {
    super(id);
  }

  static create(input: CreateNotificationInput): Notification {
    return new Notification(randomUUID(), {
      tenantId: input.tenantId,
      userId: input.userId,
      type: input.type,
      payload: { ...input.payload },
      sourceKey: input.sourceKey,
      createdAt: input.now,
    });
  }

  static restore(id: string, props: NotificationProps): Notification {
    return new Notification(id, props);
  }

  // Ler de novo não muda a data da primeira leitura.
  markRead(now: Date): void {
    if (this.props.readAt) return;
    this.props = { ...this.props, readAt: now };
  }

  get isRead(): boolean {
    return this.props.readAt !== undefined;
  }

  get tenantId(): string {
    return this.props.tenantId;
  }

  get userId(): string {
    return this.props.userId;
  }

  get type(): NotificationType {
    return this.props.type;
  }

  get payload(): NotificationPayload {
    return { ...this.props.payload };
  }

  get sourceKey(): string {
    return this.props.sourceKey;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get readAt(): Date | undefined {
    return this.props.readAt;
  }
}
