import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../core/database/prisma.service';
import { type Page, type PageRequest, pageOffset, toPage } from '../../../core/pagination/page';
import type { NotificationRepository } from '../application/ports';
import {
  Notification,
  type NotificationPayload,
  type NotificationType,
} from '../domain/notification';

interface NotificationRow {
  id: string;
  tenantId: string;
  userId: string;
  type: string;
  payload: unknown;
  sourceKey: string;
  createdAt: Date;
  readAt: Date | null;
}

// jsonb volta como unknown: só texto entra no payload, que por contrato carrega apenas ids.
function toPayload(value: unknown): NotificationPayload {
  if (typeof value !== 'object' || value === null) return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
}

function toNotification(row: NotificationRow): Notification {
  return Notification.restore(row.id, {
    tenantId: row.tenantId,
    userId: row.userId,
    type: row.type as NotificationType,
    payload: toPayload(row.payload),
    sourceKey: row.sourceKey,
    createdAt: row.createdAt,
    readAt: row.readAt ?? undefined,
  });
}

@Injectable()
export class PrismaNotificationRepository implements NotificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPageForUser(
    userId: string,
    filter: { unreadOnly: boolean },
    page: PageRequest,
  ): Promise<Page<Notification>> {
    const where = { userId, ...(filter.unreadOnly ? { readAt: null } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.client().notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: pageOffset(page),
        take: page.limit,
      }),
      this.prisma.client().notification.count({ where }),
    ]);
    return toPage(rows.map(toNotification), total, page);
  }

  async findByIdForUser(id: string, userId: string): Promise<Notification | null> {
    const row = await this.prisma.client().notification.findFirst({ where: { id, userId } });
    return row ? toNotification(row) : null;
  }

  async save(notification: Notification): Promise<void> {
    await this.prisma.client().notification.update({
      where: { id: notification.id },
      data: { readAt: notification.readAt ?? null },
    });
  }

  async createIgnoringDuplicates(notifications: Notification[]): Promise<number> {
    if (notifications.length === 0) return 0;
    const result = await this.prisma.client().notification.createMany({
      data: notifications.map((notification) => ({
        id: notification.id,
        tenantId: notification.tenantId,
        userId: notification.userId,
        type: notification.type,
        payload: notification.payload,
        sourceKey: notification.sourceKey,
        createdAt: notification.createdAt,
      })),
      skipDuplicates: true,
    });
    return result.count;
  }

  async markAllRead(userId: string, now: Date): Promise<number> {
    const result = await this.prisma.client().notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: now },
    });
    return result.count;
  }

  async markReadBySource(userId: string, sourceKeys: string[], now: Date): Promise<number> {
    const result = await this.prisma.client().notification.updateMany({
      where: { userId, sourceKey: { in: sourceKeys }, readAt: null },
      data: { readAt: now },
    });
    return result.count;
  }
}
