'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input } from '@/components/ui/form';
import { Alert, Badge, Card, CardTitle, EmptyState } from '@/components/ui/surface';
import { type SpaceDetail as SpaceView, useSpace, useSpaceActions } from '@/lib/api/admin';
import { errorMessage } from '@/lib/api/client';
import { useCondominium } from '@/lib/condominium-context';
import { formatDateOnly, formatDateTime } from '@/lib/format';
import { localToIso } from '@/lib/local-time';
import { valuesFromSpace } from '@/lib/space-form';
import { SpaceForm } from '../space-form';

type Actions = ReturnType<typeof useSpaceActions>;

function ExceptionsCard({ space, actions }: { space: SpaceView; actions: Actions }) {
  const [date, setDate] = useState('');
  const [closed, setClosed] = useState(true);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('18:00');
  const [failure, setFailure] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    if (!date) {
      setFailure('Escolha a data.');
      return;
    }
    try {
      await actions.addException.mutateAsync({
        spaceId: space.id,
        exception: closed
          ? { date, isClosed: true }
          : { date, isClosed: false, startTime, endTime },
      });
      setDate('');
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível salvar a exceção.'));
    }
  };

  return (
    <Card>
      <CardTitle className="mb-1">Exceções de funcionamento</CardTitle>
      <p className="mb-3 text-sm text-muted-foreground">
        Um dia específico fechado ou com outro horário, como um feriado. Vale no lugar da grade da
        semana naquele dia.
      </p>
      {space.exceptions.length > 0 ? (
        <ul aria-label="Exceções" className="mb-4 divide-y divide-border">
          {space.exceptions.map((exception) => (
            <li key={exception.date} className="py-2 text-sm">
              <span className="font-medium">{formatDateOnly(exception.date)}</span> ·{' '}
              {exception.isClosed ? 'Fechado' : `${exception.startTime} às ${exception.endTime}`}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState>Nenhuma exceção por vir.</EmptyState>
      )}
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3" noValidate>
        {failure ? <Alert tone="error">{failure}</Alert> : null}
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Data da exceção" htmlFor="exception-date">
            <Input
              id="exception-date"
              type="date"
              className="w-44"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
          <Checkbox
            className="pb-2.5"
            label="Fechado o dia todo"
            checked={closed}
            onChange={(event) => setClosed(event.target.checked)}
          />
          {closed ? null : (
            <>
              <Input
                type="time"
                aria-label="Abertura na exceção"
                className="w-32"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
              />
              <Input
                type="time"
                aria-label="Fechamento na exceção"
                className="w-32"
                value={endTime}
                onChange={(event) => setEndTime(event.target.value)}
              />
            </>
          )}
          <Button type="submit" disabled={actions.addException.isPending}>
            Salvar exceção
          </Button>
        </div>
      </form>
    </Card>
  );
}

function BlocksCard({
  space,
  actions,
  timeZone,
}: {
  space: SpaceView;
  actions: Actions;
  timeZone: string;
}) {
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [reason, setReason] = useState('');
  const [failure, setFailure] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    if (!startAt || !endAt || !reason.trim()) {
      setFailure('Informe início, fim e motivo.');
      return;
    }
    if (endAt <= startAt) {
      setFailure('O fim precisa ser depois do início.');
      return;
    }
    try {
      await actions.block.mutateAsync({
        spaceId: space.id,
        block: {
          startAt: localToIso(startAt, timeZone),
          endAt: localToIso(endAt, timeZone),
          reason: reason.trim(),
        },
      });
      setStartAt('');
      setEndAt('');
      setReason('');
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível bloquear o espaço.'));
    }
  };

  return (
    <Card>
      <CardTitle className="mb-1">Bloqueios</CardTitle>
      <p className="mb-3 text-sm text-muted-foreground">
        Período em que o espaço não recebe reserva, como uma manutenção. Horários no fuso do
        condomínio.
      </p>
      {space.blocks.length > 0 ? (
        <ul aria-label="Bloqueios" className="mb-4 divide-y divide-border">
          {space.blocks.map((block) => (
            <li key={block.id} className="py-2 text-sm">
              <span className="font-medium">{block.reason}</span> ·{' '}
              {formatDateTime(block.startAt, timeZone)} até {formatDateTime(block.endAt, timeZone)}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState>Nenhum bloqueio por vir.</EmptyState>
      )}
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3" noValidate>
        {failure ? <Alert tone="error">{failure}</Alert> : null}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Início do bloqueio" htmlFor="block-start">
            <Input
              id="block-start"
              type="datetime-local"
              value={startAt}
              onChange={(event) => setStartAt(event.target.value)}
            />
          </Field>
          <Field label="Fim do bloqueio" htmlFor="block-end">
            <Input
              id="block-end"
              type="datetime-local"
              value={endAt}
              onChange={(event) => setEndAt(event.target.value)}
            />
          </Field>
          <Field label="Motivo" htmlFor="block-reason">
            <Input
              id="block-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </div>
        <Button type="submit" className="self-start" disabled={actions.block.isPending}>
          Bloquear
        </Button>
      </form>
    </Card>
  );
}

export function SpaceDetail({ id }: { id: string }) {
  const router = useRouter();
  const { membership, can } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const timeZone = membership?.timezone ?? 'America/Sao_Paulo';
  const space = useSpace(condominiumId, id);
  const actions = useSpaceActions(condominiumId);
  const [saved, setSaved] = useState(false);

  if (space.isPending) return <p className="text-sm text-muted-foreground">Carregando...</p>;
  if (space.error || !space.data) {
    return <Alert tone="error">{errorMessage(space.error)}</Alert>;
  }

  const data = space.data;
  const { values, scheduleLocked } = valuesFromSpace(data);
  return (
    <div className="flex flex-col gap-5">
      <Link href="/espacos" className="text-sm text-primary hover:underline">
        Voltar para espaços
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{data.name}</h1>
        <Badge tone={data.status === 'ACTIVE' ? 'success' : 'neutral'}>
          {data.status === 'ACTIVE' ? 'Ativo' : 'Inativo'}
        </Badge>
      </div>

      {saved ? <Alert tone="success">Alterações salvas.</Alert> : null}
      {can('space.update') ? (
        <SpaceForm
          key={space.dataUpdatedAt}
          initial={values}
          editing
          scheduleLocked={scheduleLocked}
          submitLabel="Salvar alterações"
          pendingLabel="Salvando..."
          onSubmit={async ({ schedule, ...rules }) => {
            setSaved(false);
            await actions.update.mutateAsync({ spaceId: id, changes: rules });
            if (!scheduleLocked) {
              await actions.replaceSchedule.mutateAsync({ spaceId: id, entries: schedule });
            }
            setSaved(true);
          }}
          onCancel={() => router.push('/espacos')}
        />
      ) : null}

      {can('space.update') ? <ExceptionsCard space={data} actions={actions} /> : null}
      {can('space.block') ? (
        <BlocksCard space={data} actions={actions} timeZone={timeZone} />
      ) : null}
    </div>
  );
}
