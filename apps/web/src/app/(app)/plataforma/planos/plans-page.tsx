'use client';

import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { MaskedInput } from '@/components/ui/masked-input';
import { Alert, Card, CardTitle, ListStatus, RetryAlert } from '@/components/ui/surface';
import { errorMessage } from '@/lib/api/client';
import { type Plan, usePlanActions, usePlans } from '@/lib/api/platform';
import { maskMoney, moneyFromApi, moneyToApi } from '@/lib/masks';
import { formatPrice } from '@/lib/platform-labels';

function PlanForm({
  idPrefix,
  initial,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
}: {
  idPrefix: string;
  initial?: Plan;
  submitLabel: string;
  busy: boolean;
  onSubmit: (plan: { name: string; price: string }) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [price, setPrice] = useState(moneyFromApi(initial?.price));
  const [failure, setFailure] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    const apiPrice = moneyToApi(price);
    if (!name.trim() || name.trim().length > 60) {
      setFailure('Use de 1 a 60 caracteres no nome.');
      return;
    }
    if (!apiPrice) {
      setFailure('Preço em reais, com até 2 casas decimais, como 149,90.');
      return;
    }
    const saved = await onSubmit({ name: name.trim(), price: apiPrice });
    if (saved && !initial) {
      setName('');
      setPrice('');
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3" noValidate>
      {failure ? <Alert tone="error">{failure}</Alert> : null}
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Nome do plano" htmlFor={`${idPrefix}-name`}>
          <Input
            id={`${idPrefix}-name`}
            className="w-56"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Preço mensal (R$)" htmlFor={`${idPrefix}-price`}>
          <MaskedInput
            id={`${idPrefix}-price`}
            inputMode="numeric"
            className="w-36"
            placeholder="0,00"
            mask={maskMoney}
            value={price}
            onValueChange={setPrice}
          />
        </Field>
        <Button type="submit" size="sm" loading={busy}>
          {submitLabel}
        </Button>
        {onCancel ? (
          <Button size="sm" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function PlanRow({
  plan,
  busy,
  onSave,
}: {
  plan: Plan;
  busy: boolean;
  onSave: (changes: { name: string; price: string }) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const limits = Object.keys(plan.limits).length > 0 ? JSON.stringify(plan.limits) : undefined;

  return (
    <li className="py-3">
      {editing ? (
        <PlanForm
          idPrefix={`plan-${plan.id}`}
          initial={plan}
          submitLabel="Salvar plano"
          busy={busy}
          onSubmit={async (changes) => {
            const saved = await onSave(changes);
            if (saved) setEditing(false);
            return saved;
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-medium">{plan.name}</p>
            <p className="text-sm text-muted-foreground">
              {formatPrice(plan.price)} por mês{limits ? ` · limites ${limits}` : ''}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            Editar {plan.name}
          </Button>
        </div>
      )}
    </li>
  );
}

export function PlansPage() {
  const plans = usePlans();
  const { create, update } = usePlanActions();
  const [failure, setFailure] = useState<string>();

  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    setFailure(undefined);
    try {
      await action();
      return true;
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível salvar o plano.'));
      return false;
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold">Planos</h1>
        <p className="text-sm text-muted-foreground">
          Catálogo que as assinaturas dos clientes usam. A cobrança acontece fora da plataforma.
        </p>
      </div>

      {failure ? <Alert tone="error">{failure}</Alert> : null}
      {plans.error ? (
        <RetryAlert message={errorMessage(plans.error)} onRetry={() => void plans.refetch()} />
      ) : null}

      <Card>
        {plans.data && plans.data.length > 0 ? (
          <ul aria-label="Planos" className="divide-y divide-border">
            {plans.data.map((plan) => (
              <PlanRow
                key={plan.id}
                plan={plan}
                busy={update.isPending}
                onSave={(changes) => run(() => update.mutateAsync({ id: plan.id, ...changes }))}
              />
            ))}
          </ul>
        ) : (
          <ListStatus
            pending={plans.isPending}
            failed={Boolean(plans.error)}
            empty="Nenhum plano no catálogo."
          />
        )}
      </Card>

      <Card>
        <CardTitle className="mb-3">Novo plano</CardTitle>
        <PlanForm
          idPrefix="new-plan"
          submitLabel="Criar plano"
          busy={create.isPending}
          onSubmit={(plan) => run(() => create.mutateAsync(plan))}
        />
      </Card>
    </div>
  );
}
