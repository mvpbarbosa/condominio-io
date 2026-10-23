'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { Alert, Badge, Card, ListStatus, RetryAlert } from '@/components/ui/surface';
import { ApiError, errorMessage } from '@/lib/api/client';
import {
  type ReservationAction,
  useReservationAction,
  useReservations,
  useSpaces,
  useUnitOptions,
} from '@/lib/api/reservations';
import type { Reservation } from '@/lib/api/types';
import { useCondominium } from '@/lib/condominium-context';
import { actionsFor, filterFor, type ReservationTab } from '@/lib/reservation-actions';
import { formatPeriod, RESERVATION_STATUS } from '@/lib/format';
import { cn } from '@/lib/utils';

const ACTION_LABELS: Record<
  ReservationAction,
  { label: string; title: string; description: string; confirm: string }
> = {
  approve: {
    label: 'Aprovar',
    title: 'Aprovar a reserva?',
    description: 'A reserva fica confirmada e quem pediu recebe o aviso.',
    confirm: 'Aprovar',
  },
  reject: {
    label: 'Recusar',
    title: 'Recusar a reserva?',
    description: 'O horário volta a ficar livre e quem pediu recebe o aviso.',
    confirm: 'Recusar',
  },
  cancel: {
    label: 'Cancelar',
    title: 'Cancelar a reserva?',
    description: 'O horário volta a ficar livre. Isso não pode ser desfeito.',
    confirm: 'Cancelar reserva',
  },
};

function ReservationRow({
  reservation,
  spaceName,
  unitLabel,
  timeZone,
  actions,
  onAction,
  busy,
}: {
  reservation: Reservation;
  spaceName: string;
  unitLabel?: string;
  timeZone: string;
  actions: ReservationAction[];
  onAction: (action: ReservationAction) => void;
  busy: boolean;
}) {
  const confirm = useConfirm();
  const status = RESERVATION_STATUS[reservation.status];
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="font-medium">{spaceName}</p>
        <p className="text-sm text-muted-foreground">
          {formatPeriod(reservation.startAt, reservation.endAt, timeZone)}
          {unitLabel ? ` · Unidade ${unitLabel}` : ''}
          {reservation.guestCount > 0 ? ` · ${reservation.guestCount} convidado(s)` : ''}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={status.tone}>{status.label}</Badge>
        {actions.map((action) => (
          <Button
            key={action}
            size="sm"
            variant={action === 'approve' ? 'primary' : 'secondary'}
            disabled={busy}
            onClick={() =>
              void confirm({
                title: ACTION_LABELS[action].title,
                description: `${spaceName}, ${formatPeriod(reservation.startAt, reservation.endAt, timeZone)}. ${ACTION_LABELS[action].description}`,
                confirmLabel: ACTION_LABELS[action].confirm,
                cancelLabel: 'Voltar',
                tone: action === 'approve' ? 'primary' : 'destructive',
              }).then((confirmed) => {
                if (confirmed) onAction(action);
              })
            }
          >
            {ACTION_LABELS[action].label}
          </Button>
        ))}
      </div>
    </li>
  );
}

export function ReservationsPage() {
  const { me, membership, can } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const timeZone = membership?.timezone ?? 'America/Sao_Paulo';
  const manages = can('reservation.approve');
  const [tab, setTab] = useState<ReservationTab>('upcoming');
  const filter = useMemo(() => filterFor(tab), [tab]);

  const reservations = useReservations(condominiumId, filter);
  const spaces = useSpaces(condominiumId);
  const units = useUnitOptions(condominiumId, me.person.id, manages);
  const action = useReservationAction(condominiumId);

  const spaceNames = new Map(spaces.data?.map((space) => [space.id, space.name]));
  const unitLabels = new Map(units.data?.map((unit) => [unit.id, unit.label]));
  const tabs: { id: ReservationTab; label: string }[] = [
    { id: 'upcoming', label: 'Próximas' },
    ...(manages ? [{ id: 'pending' as const, label: 'Aguardando aprovação' }] : []),
    { id: 'history', label: 'Anteriores' },
  ];

  const failure = !action.error
    ? undefined
    : action.error instanceof ApiError && action.error.code === 'RESERVATION_POLICY_VIOLATION'
      ? 'O prazo para cancelar esta reserva já passou.'
      : errorMessage(action.error);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Reservas</h1>
        {can('reservation.create') ? (
          <Link
            href="/reservas/nova"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus aria-hidden className="h-4 w-4" />
            Nova reserva
          </Link>
        ) : null}
      </div>

      <div
        role="tablist"
        aria-label="Filtro de reservas"
        className="flex gap-1 border-b border-border"
      >
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm font-medium',
              tab === item.id
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {failure ? <Alert tone="error">{failure}</Alert> : null}
      {reservations.error ? (
        <RetryAlert
          message={errorMessage(reservations.error)}
          onRetry={() => void reservations.refetch()}
        />
      ) : null}

      <Card>
        {reservations.data && reservations.data.data.length > 0 ? (
          <ul className="divide-y divide-border">
            {reservations.data.data.map((reservation) => (
              <ReservationRow
                key={reservation.id}
                reservation={reservation}
                spaceName={spaceNames.get(reservation.spaceId) ?? 'Espaço'}
                unitLabel={unitLabels.get(reservation.unitId)}
                timeZone={timeZone}
                actions={actionsFor(reservation, me.id, manages)}
                busy={action.isPending}
                onAction={(chosen) => action.mutate({ id: reservation.id, action: chosen })}
              />
            ))}
          </ul>
        ) : (
          <ListStatus
            pending={reservations.isPending}
            failed={Boolean(reservations.error)}
            empty={tab === 'pending' ? 'Nada aguardando aprovação.' : 'Nenhuma reserva por aqui.'}
          />
        )}
      </Card>
    </div>
  );
}
