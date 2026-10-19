'use client';

import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { MaskedInput } from '@/components/ui/masked-input';
import { Alert, Badge, Card, CardTitle, ListStatus, RetryAlert } from '@/components/ui/surface';
import { ApiError, errorMessage } from '@/lib/api/client';
import {
  type ChangeRequest,
  type RequestStatus,
  useChangeRequests,
  useRequestActions,
} from '@/lib/api/people';
import { useCondominium } from '@/lib/condominium-context';
import { formatDateTime } from '@/lib/format';
import { isValidPhone, maskPhone, onlyDigits } from '@/lib/masks';
import { describeChange, formatPhone, REQUEST_STATUS } from '@/lib/people-labels';
import { cn } from '@/lib/utils';

function OpenRequest() {
  const { me, membership } = useCondominium();
  const { open } = useRequestActions(membership?.condominiumId);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [failure, setFailure] = useState<string>();
  const [sent, setSent] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    setSent(false);
    const payload = {
      fullName: fullName.trim() || undefined,
      phone: phone ? onlyDigits(phone) : undefined,
    };
    if (!payload.fullName && !payload.phone) {
      setFailure('Informe o que deve mudar: o nome, o telefone ou os dois.');
      return;
    }
    if (phone && !isValidPhone(phone)) {
      setFailure('Informe o telefone com DDD, como (11) 91234-5678.');
      return;
    }
    try {
      await open.mutateAsync(payload);
      setFullName('');
      setPhone('');
      setSent(true);
    } catch (error) {
      setFailure(
        error instanceof ApiError && error.code === 'VALIDATION_ERROR'
          ? 'Confira o nome e o telefone. Use DDD e número, como (11) 91234-5678.'
          : errorMessage(error, 'Não foi possível enviar o pedido.'),
      );
    }
  };

  return (
    <Card>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4" noValidate>
        <div>
          <CardTitle>Pedir alteração dos meus dados</CardTitle>
          <p className="text-sm text-muted-foreground">
            Hoje: {me.person.fullName}
            {me.person.phone ? ` · ${formatPhone(me.person.phone)}` : ''}. A administração analisa o
            pedido e, se aprovar, seus dados mudam. Deixe em branco o que continua igual.
          </p>
        </div>
        {failure ? <Alert tone="error">{failure}</Alert> : null}
        {sent ? <Alert tone="success">Pedido enviado para análise.</Alert> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Novo nome completo" htmlFor="request-name">
            <Input
              id="request-name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
            />
          </Field>
          <Field label="Novo telefone" htmlFor="request-phone">
            <MaskedInput
              id="request-phone"
              type="tel"
              inputMode="tel"
              placeholder="(00) 00000-0000"
              mask={maskPhone}
              value={phone}
              onValueChange={setPhone}
            />
          </Field>
        </div>
        <Button type="submit" className="self-start" loading={open.isPending}>
          {open.isPending ? 'Enviando...' : 'Enviar pedido'}
        </Button>
      </form>
    </Card>
  );
}

function RequestRow({
  request,
  timeZone,
  canReview,
  busy,
  onReview,
}: {
  request: ChangeRequest;
  timeZone: string;
  canReview: boolean;
  busy: boolean;
  onReview: (decision: 'approve' | 'reject') => void;
}) {
  const [confirming, setConfirming] = useState<'approve' | 'reject'>();
  const status = REQUEST_STATUS[request.status];

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="font-medium">
          {canReview ? (request.requesterName ?? 'Morador') : 'Alteração dos meus dados'}
        </p>
        <ul className="text-sm text-muted-foreground">
          {describeChange(request.payload).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">
          Pedido em {formatDateTime(request.createdAt, timeZone)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={status.tone}>{status.label}</Badge>
        {canReview && request.status === 'PENDING' ? (
          confirming ? (
            <>
              <span className="text-sm">
                {confirming === 'approve' ? 'Aprovar e aplicar a alteração?' : 'Recusar o pedido?'}
              </span>
              <Button
                size="sm"
                variant={confirming === 'approve' ? 'primary' : 'destructive'}
                loading={busy}
                onClick={() => {
                  onReview(confirming);
                  setConfirming(undefined);
                }}
              >
                Sim
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setConfirming(undefined)}>
                Não
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" disabled={busy} onClick={() => setConfirming('approve')}>
                Aprovar
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => setConfirming('reject')}
              >
                Recusar
              </Button>
            </>
          )
        ) : null}
      </div>
    </li>
  );
}

export function RequestsPage() {
  const { membership, can } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const timeZone = membership?.timezone ?? 'America/Sao_Paulo';
  const canReview = can('request.review');
  const [tab, setTab] = useState<RequestStatus | 'all'>(canReview ? 'PENDING' : 'all');
  const requests = useChangeRequests(condominiumId, tab === 'all' ? undefined : tab);
  const { review } = useRequestActions(condominiumId);
  const tabs: { id: RequestStatus | 'all'; label: string }[] = canReview
    ? [
        { id: 'PENDING', label: 'Aguardando análise' },
        { id: 'all', label: 'Todos' },
      ]
    : [];

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Pedidos</h1>

      <OpenRequest />

      {tabs.length > 0 ? (
        <div
          role="tablist"
          aria-label="Filtro de pedidos"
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
      ) : null}

      {review.error ? (
        <Alert tone="error">
          {errorMessage(review.error, 'Não foi possível analisar o pedido.')}
        </Alert>
      ) : null}
      {requests.error ? (
        <RetryAlert
          message={errorMessage(requests.error)}
          onRetry={() => void requests.refetch()}
        />
      ) : null}

      <Card>
        <CardTitle className="mb-2">
          {canReview ? 'Pedidos do condomínio' : 'Meus pedidos'}
        </CardTitle>
        {requests.data && requests.data.data.length > 0 ? (
          <ul className="divide-y divide-border">
            {requests.data.data.map((request) => (
              <RequestRow
                key={request.id}
                request={request}
                timeZone={timeZone}
                canReview={canReview}
                busy={review.isPending}
                onReview={(decision) => review.mutate({ id: request.id, decision })}
              />
            ))}
          </ul>
        ) : (
          <ListStatus
            pending={requests.isPending}
            failed={Boolean(requests.error)}
            empty={
              tab === 'PENDING' ? 'Nenhum pedido aguardando análise.' : 'Nenhum pedido por aqui.'
            }
          />
        )}
      </Card>
    </div>
  );
}
