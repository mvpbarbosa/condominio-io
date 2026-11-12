'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { Alert, Badge, Card, ListStatus, RetryAlert } from '@/components/ui/surface';
import { useSpaceActions } from '@/lib/api/admin';
import { errorMessage } from '@/lib/api/client';
import { type Space, useSpaces } from '@/lib/api/reservations';
import { useCondominium } from '@/lib/condominium-context';
import { crossesMidnight, reservationLength, spaceTypeLabel, WEEKDAYS } from '@/lib/space-form';

function scheduleSummary(space: Space): string {
  if (space.schedule.length === 0) return 'Sem horário de funcionamento';
  return [...space.schedule]
    .sort(
      (left, right) =>
        left.weekday - right.weekday || left.startTime.localeCompare(right.startTime),
    )
    .map((entry) => {
      const day = WEEKDAYS[entry.weekday]?.slice(0, 3);
      if (entry.startTime === '00:00' && entry.endTime === '24:00') return `${day} o dia todo`;
      const next = crossesMidnight(entry.startTime, entry.endTime) ? ' do dia seguinte' : '';
      return `${day} ${entry.startTime} às ${entry.endTime}${next}`;
    })
    .join(' · ');
}

function SpaceRow({
  space,
  canUpdate,
  busy,
  onStatus,
}: {
  space: Space;
  canUpdate: boolean;
  busy: boolean;
  onStatus: (status: 'ACTIVE' | 'INACTIVE') => void;
}) {
  const confirm = useConfirm();
  const active = space.status === 'ACTIVE';

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <Link
          href={`/espacos/${space.id}`}
          className="font-medium hover:text-primary hover:underline"
        >
          {space.name}
        </Link>
        <p className="text-sm text-muted-foreground">
          {spaceTypeLabel(space.type)} · até {space.capacity} pessoas · {space.guestLimit}{' '}
          convidado(s) ·{' '}
          {space.reservationMode === 'FULL_PERIOD'
            ? 'reserva do dia inteiro'
            : `reservas de ${reservationLength(space).toLowerCase()}`}{' '}
          · {space.approvalRequired ? 'com aprovação' : 'confirma na hora'}
        </p>
        <p className="text-sm text-muted-foreground">{scheduleSummary(space)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={active ? 'success' : 'neutral'}>{active ? 'Ativo' : 'Inativo'}</Badge>
        {canUpdate ? (
          active ? (
            <Button
              size="sm"
              variant="secondary"
              loading={busy}
              onClick={() =>
                void confirm({
                  title: `Desativar ${space.name}?`,
                  description:
                    'Novas reservas deixam de ser aceitas. As reservas já feitas continuam valendo.',
                  confirmLabel: 'Desativar',
                }).then((confirmed) => {
                  if (confirmed) onStatus('INACTIVE');
                })
              }
            >
              Desativar
            </Button>
          ) : (
            <Button size="sm" loading={busy} onClick={() => onStatus('ACTIVE')}>
              Reativar
            </Button>
          )
        ) : null}
      </div>
    </li>
  );
}

export function SpacesPage() {
  const { membership, can } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const spaces = useSpaces(condominiumId);
  const { setStatus } = useSpaceActions(condominiumId);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Espaços</h1>
        {can('space.create') ? (
          <Link
            href="/espacos/novo"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus aria-hidden className="h-4 w-4" />
            Novo espaço
          </Link>
        ) : null}
      </div>

      {setStatus.error ? (
        <Alert tone="error">{errorMessage(setStatus.error, 'Não foi possível salvar.')}</Alert>
      ) : null}
      {spaces.error ? (
        <RetryAlert message={errorMessage(spaces.error)} onRetry={() => void spaces.refetch()} />
      ) : null}

      <Card>
        {spaces.data && spaces.data.length > 0 ? (
          <ul className="divide-y divide-border">
            {spaces.data.map((space) => (
              <SpaceRow
                key={space.id}
                space={space}
                canUpdate={can('space.update')}
                busy={setStatus.isPending}
                onStatus={(status) => setStatus.mutate({ spaceId: space.id, status })}
              />
            ))}
          </ul>
        ) : (
          <ListStatus
            pending={spaces.isPending}
            failed={Boolean(spaces.error)}
            empty="Nenhum espaço cadastrado ainda."
          />
        )}
      </Card>
    </div>
  );
}
