'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, Badge, Card, ListStatus, RetryAlert } from '@/components/ui/surface';
import { errorMessage } from '@/lib/api/client';
import { notificationHref, useMarkNotifications, useNotifications } from '@/lib/api/community';
import type { Notification } from '@/lib/api/types';
import { useCondominium } from '@/lib/condominium-context';
import { formatDateTime, notificationLabel } from '@/lib/format';
import { cn } from '@/lib/utils';

export function NotificationsPage() {
  const router = useRouter();
  const { memberships, membership, selectCondominium } = useCondominium();
  const [unreadOnly, setUnreadOnly] = useState(true);
  const notifications = useNotifications(unreadOnly);
  const { markRead, markAllRead } = useMarkNotifications();
  const timeZone = membership?.timezone ?? 'America/Sao_Paulo';
  const names = new Map(memberships.map((item) => [item.condominiumId, item.condominiumName]));

  // A notificação pode ser de outro condomínio do usuário: abre no contexto dela. Marcar como
  // lida é secundário: se falhar, a pessoa ainda chega ao que a notificação aponta.
  const open = async (notification: Notification) => {
    if (!notification.read) await markRead.mutateAsync(notification.id).catch(() => undefined);
    const href = notificationHref(notification);
    if (!href) return;
    if (notification.payload.condominiumId !== membership?.condominiumId) {
      selectCondominium(notification.payload.condominiumId);
    }
    router.push(href);
  };

  const items = notifications.data?.data ?? [];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Notificações</h1>
        <Button
          variant="secondary"
          size="sm"
          loading={markAllRead.isPending}
          onClick={() => markAllRead.mutate()}
        >
          Marcar todas como lidas
        </Button>
      </div>

      <div
        role="tablist"
        aria-label="Filtro de notificações"
        className="flex gap-1 border-b border-border"
      >
        {(
          [
            [true, 'Não lidas'],
            [false, 'Todas'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={label}
            type="button"
            role="tab"
            aria-selected={unreadOnly === value}
            onClick={() => setUnreadOnly(value)}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm font-medium',
              unreadOnly === value
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {markAllRead.error ? (
        <Alert tone="error">{errorMessage(markAllRead.error, 'Não foi possível marcar.')}</Alert>
      ) : null}
      {notifications.error ? (
        <RetryAlert
          message={errorMessage(notifications.error)}
          onRetry={() => void notifications.refetch()}
        />
      ) : null}

      <Card>
        {items.length > 0 ? (
          <ul className="divide-y divide-border">
            {items.map((notification) => (
              <li key={notification.id}>
                <button
                  type="button"
                  onClick={() => void open(notification)}
                  className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left hover:bg-muted/60"
                >
                  <span className="flex items-center gap-2">
                    {notification.read ? null : (
                      <span aria-label="Não lida" className="h-2 w-2 rounded-full bg-primary" />
                    )}
                    <span className={cn('text-sm', notification.read ? '' : 'font-semibold')}>
                      {notificationLabel(notification.type)}
                    </span>
                    {memberships.length > 1 ? (
                      <Badge>{names.get(notification.payload.condominiumId) ?? 'Condomínio'}</Badge>
                    ) : null}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {formatDateTime(notification.createdAt, timeZone)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <ListStatus
            pending={notifications.isPending}
            failed={Boolean(notifications.error)}
            empty={unreadOnly ? 'Nenhuma notificação nova.' : 'Nenhuma notificação ainda.'}
          />
        )}
      </Card>
    </div>
  );
}
