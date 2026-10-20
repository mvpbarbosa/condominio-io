'use client';

import { useQuery } from '@tanstack/react-query';
import { Bell, CalendarDays, ClipboardCheck, Megaphone } from 'lucide-react';
import Link from 'next/link';
import type { ComponentType, ReactNode } from 'react';
import { Alert, Badge, Card, CardTitle, ListStatus } from '@/components/ui/surface';
import { api } from '@/lib/api/client';
import type { Communication, Notification, Page, Reservation } from '@/lib/api/types';
import { useCondominium } from '@/lib/condominium-context';
import {
  firstName,
  formatDateTime,
  formatPeriod,
  notificationLabel,
  RESERVATION_STATUS,
} from '@/lib/format';

interface SpaceSummary {
  id: string;
  name: string;
}

function Section({
  title,
  icon: Icon,
  href,
  children,
}: {
  title: string;
  icon: ComponentType<{ className?: string }>;
  href?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <div className="mb-3 flex items-center gap-2">
        <Icon aria-hidden className="h-4 w-4 text-primary" />
        <CardTitle>{title}</CardTitle>
        {href ? (
          <Link href={href} className="ml-auto text-sm font-medium text-primary hover:underline">
            Ver todas
          </Link>
        ) : null}
      </div>
      {children}
    </Card>
  );
}

function useSpaceNames(condominiumId: string | undefined) {
  return useQuery({
    queryKey: ['spaces', condominiumId, 'names'],
    enabled: Boolean(condominiumId),
    queryFn: async () => {
      const page = await api<Page<SpaceSummary>>('spaces', {
        condominiumId,
        query: { limit: 100 },
      });
      return new Map(page.data.map((space) => [space.id, space.name]));
    },
  });
}

function ReservationList({
  reservations,
  timeZone,
  spaces,
}: {
  reservations: Reservation[];
  timeZone: string;
  spaces?: Map<string, string>;
}) {
  return (
    <ul className="divide-y divide-border">
      {reservations.map((reservation) => {
        const status = RESERVATION_STATUS[reservation.status];
        return (
          <li
            key={reservation.id}
            className="flex flex-wrap items-center justify-between gap-2 py-2.5"
          >
            <div>
              <p className="text-sm font-medium">{spaces?.get(reservation.spaceId) ?? 'Espaço'}</p>
              <p className="text-sm text-muted-foreground">
                {formatPeriod(reservation.startAt, reservation.endAt, timeZone)}
              </p>
            </div>
            <Badge tone={status.tone}>{status.label}</Badge>
          </li>
        );
      })}
    </ul>
  );
}

export function Dashboard() {
  const { me, membership, can, canOnPlatform } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const timeZone = membership?.timezone ?? 'America/Sao_Paulo';
  const spaces = useSpaceNames(condominiumId);

  const readsReservations = can('reservation.read');
  const upcoming = useQuery({
    queryKey: ['reservations', condominiumId, 'upcoming'],
    enabled: Boolean(condominiumId) && readsReservations,
    queryFn: () =>
      api<Page<Reservation>>('reservations', {
        condominiumId,
        query: { from: new Date().toISOString(), sort: 'startAt:asc', limit: 5 },
      }),
  });
  const pending = useQuery({
    queryKey: ['reservations', condominiumId, 'pending'],
    enabled: Boolean(condominiumId) && can('reservation.approve'),
    queryFn: () =>
      api<Page<Reservation>>('reservations', {
        condominiumId,
        query: { status: 'PENDING', sort: 'startAt:asc', limit: 5 },
      }),
  });
  const notifications = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () =>
      api<Page<Notification>>('notifications', { query: { unreadOnly: true, limit: 5 } }),
  });
  const communications = useQuery({
    queryKey: ['communications', condominiumId, 'latest'],
    enabled: Boolean(condominiumId),
    queryFn: () =>
      api<Page<Communication>>('communications', { condominiumId, query: { limit: 3 } }),
  });

  if (!membership) {
    const platform = [
      canOnPlatform('platform.tenant.manage')
        ? { href: '/plataforma/clientes', label: 'Clientes e condomínios' }
        : undefined,
      canOnPlatform('platform.plan.manage')
        ? { href: '/plataforma/planos', label: 'Catálogo de planos' }
        : undefined,
    ].filter((item) => item !== undefined);
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Olá, {firstName(me.person.fullName)}</h1>
        {platform.length > 0 ? (
          <Card>
            <CardTitle className="mb-2">Você administra a plataforma.</CardTitle>
            <ul className="flex flex-wrap gap-3">
              {platform.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <Alert>Você ainda não tem vínculo ativo com nenhum condomínio.</Alert>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Olá, {firstName(me.person.fullName)}</h1>
        <p className="text-sm text-muted-foreground">{membership.condominiumName}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {readsReservations ? (
          <Section title="Próximas reservas" icon={CalendarDays} href="/reservas">
            {upcoming.data && upcoming.data.data.length > 0 ? (
              <ReservationList
                reservations={upcoming.data.data}
                timeZone={timeZone}
                spaces={spaces.data}
              />
            ) : (
              <ListStatus
                pending={upcoming.isPending}
                failed={Boolean(upcoming.error)}
                empty="Nenhuma reserva por vir."
              />
            )}
          </Section>
        ) : null}

        {can('reservation.approve') ? (
          <Section title="Aguardando aprovação" icon={ClipboardCheck} href="/reservas">
            {pending.data && pending.data.data.length > 0 ? (
              <ReservationList
                reservations={pending.data.data}
                timeZone={timeZone}
                spaces={spaces.data}
              />
            ) : (
              <ListStatus
                pending={pending.isPending}
                failed={Boolean(pending.error)}
                empty="Nada para aprovar."
              />
            )}
          </Section>
        ) : null}

        <Section title="Notificações não lidas" icon={Bell} href="/notificacoes">
          {notifications.data && notifications.data.data.length > 0 ? (
            <ul className="divide-y divide-border">
              {notifications.data.data.map((notification) => (
                <li
                  key={notification.id}
                  className="flex items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <span className="font-medium">{notificationLabel(notification.type)}</span>
                  <span className="text-muted-foreground">
                    {formatDateTime(notification.createdAt, timeZone)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <ListStatus
              pending={notifications.isPending}
              failed={Boolean(notifications.error)}
              empty="Tudo em dia."
            />
          )}
        </Section>

        <Section title="Comunicados recentes" icon={Megaphone} href="/comunicados">
          {communications.data && communications.data.data.length > 0 ? (
            <ul className="divide-y divide-border">
              {communications.data.data.map((communication) => (
                <li key={communication.id} className="py-2.5">
                  <Link
                    href={`/comunicados/${communication.id}`}
                    className="text-sm font-medium hover:text-primary hover:underline"
                  >
                    {communication.title}
                  </Link>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{communication.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <ListStatus
              pending={communications.isPending}
              failed={Boolean(communications.error)}
              empty="Nenhum comunicado ainda."
            />
          )}
        </Section>
      </div>
    </div>
  );
}
