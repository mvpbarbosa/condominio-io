'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form';
import { Alert, Badge, Card, CardTitle, ListStatus, RetryAlert } from '@/components/ui/surface';
import { errorMessage } from '@/lib/api/client';
import { useTenantActions, useTenants } from '@/lib/api/platform';
import { formatDate } from '@/lib/format';
import { SUBSCRIPTION_STATUS, TENANT_STATUS, type TenantStatus } from '@/lib/platform-labels';

const PLATFORM_TIME_ZONE = 'America/Sao_Paulo';

export function ClientsPage() {
  const router = useRouter();
  const [status, setStatus] = useState<TenantStatus | ''>('');
  const tenants = useTenants(status || undefined);
  const { create } = useTenantActions();
  const [name, setName] = useState('');
  const [failure, setFailure] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 120) {
      setFailure('Use de 2 a 120 caracteres.');
      return;
    }
    try {
      const tenant = await create.mutateAsync(trimmed);
      router.push(`/plataforma/clientes/${tenant.id}`);
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível criar o cliente.'));
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold">Clientes</h1>
        <p className="text-sm text-muted-foreground">
          Administradoras e condomínios que usam a plataforma, com a assinatura de cada um.
        </p>
      </div>

      <Card>
        <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3" noValidate>
          <CardTitle>Novo cliente</CardTitle>
          {failure ? <Alert tone="error">{failure}</Alert> : null}
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Nome do cliente" htmlFor="tenant-name">
              <Input
                id="tenant-name"
                className="w-72"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Button type="submit" loading={create.isPending}>
              Criar cliente
            </Button>
          </div>
        </form>
      </Card>

      <Field label="Situação" htmlFor="tenant-status">
        <Select
          id="tenant-status"
          className="max-w-xs"
          value={status}
          onChange={(event) => setStatus(event.target.value as TenantStatus | '')}
        >
          <option value="">Todas</option>
          {(Object.keys(TENANT_STATUS) as TenantStatus[]).map((key) => (
            <option key={key} value={key}>
              {TENANT_STATUS[key].label}
            </option>
          ))}
        </Select>
      </Field>

      {tenants.error ? (
        <RetryAlert message={errorMessage(tenants.error)} onRetry={() => void tenants.refetch()} />
      ) : null}

      <Card>
        {tenants.data && tenants.data.data.length > 0 ? (
          <ul className="divide-y divide-border">
            {tenants.data.data.map((tenant) => {
              const tenantStatus = TENANT_STATUS[tenant.status];
              const subscription = tenant.subscription;
              return (
                <li key={tenant.id} className="py-3">
                  <Link
                    href={`/plataforma/clientes/${tenant.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg hover:bg-muted/60"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{tenant.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {tenant.condominiumCount} condomínio(s) ·{' '}
                        {subscription
                          ? `${subscription.planName}, até ${formatDate(subscription.currentPeriodEnd, PLATFORM_TIME_ZONE)}`
                          : 'Sem assinatura'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {subscription ? (
                        <Badge tone={SUBSCRIPTION_STATUS[subscription.status].tone}>
                          {SUBSCRIPTION_STATUS[subscription.status].label}
                        </Badge>
                      ) : null}
                      <Badge tone={tenantStatus.tone}>{tenantStatus.label}</Badge>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <ListStatus
            pending={tenants.isPending}
            failed={Boolean(tenants.error)}
            empty="Nenhum cliente."
          />
        )}
      </Card>
    </div>
  );
}
