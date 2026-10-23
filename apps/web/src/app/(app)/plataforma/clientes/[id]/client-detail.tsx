'use client';

import { Copy } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { Field, Input, Select } from '@/components/ui/form';
import { MaskedInput } from '@/components/ui/masked-input';
import {
  Alert,
  Badge,
  Card,
  CardTitle,
  EmptyState,
  LoadingState,
  RetryAlert,
} from '@/components/ui/surface';
import { invitationLink } from '@/lib/admin-labels';
import { errorMessage } from '@/lib/api/client';
import {
  type NewCondominium,
  type TenantDetail,
  type TenantSubscription,
  usePlans,
  useTenant,
  useTenantActions,
} from '@/lib/api/platform';
import { focusFirstError } from '@/lib/focus-error';
import { formatDate } from '@/lib/format';
import {
  isValidCep,
  isValidCnpj,
  isValidCpf,
  isValidPhone,
  type Mask,
  maskCep,
  maskCnpj,
  maskCpf,
  maskPhone,
  maskUf,
  onlyDigits,
  UFS,
} from '@/lib/masks';
import {
  nextSubscriptionStatuses,
  nextTenantStatuses,
  periodEndDate,
  periodEndIso,
  SUBSCRIPTION_STATUS,
  type SubscriptionStatus,
  TENANT_ACTIONS,
  TENANT_STATUS,
  type TenantStatus,
  TIMEZONES,
} from '@/lib/platform-labels';

const PLATFORM_TIME_ZONE = 'America/Sao_Paulo';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Actions = ReturnType<typeof useTenantActions>;

function StatusActions({ tenant, actions }: { tenant: TenantDetail; actions: Actions }) {
  const confirm = useConfirm();
  const [failure, setFailure] = useState<string>();
  const next = nextTenantStatuses(tenant.status);

  const apply = async (status: TenantStatus) => {
    const confirmed = await confirm({
      title: `${TENANT_ACTIONS[status].label}: ${tenant.name}`,
      description: TENANT_ACTIONS[status].confirm,
      confirmLabel: TENANT_ACTIONS[status].label,
      tone: status === 'ACTIVE' ? 'primary' : 'destructive',
    });
    if (!confirmed) return;
    setFailure(undefined);
    try {
      await actions.update.mutateAsync({ status });
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  if (next.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {failure ? <Alert tone="error">{failure}</Alert> : null}
      <div className="flex flex-wrap gap-2">
        {next.map((status) => (
          <Button
            key={status}
            size="sm"
            variant={status === 'ACTIVE' ? 'primary' : 'secondary'}
            disabled={actions.update.isPending}
            onClick={() => void apply(status)}
          >
            {TENANT_ACTIONS[status].label}
          </Button>
        ))}
      </div>
    </div>
  );
}

function OpenSubscription({ actions }: { actions: Actions }) {
  const plans = usePlans();
  const [planId, setPlanId] = useState('');
  const [status, setStatus] = useState<'TRIALING' | 'ACTIVE'>('TRIALING');
  const [periodEnd, setPeriodEnd] = useState('');
  const [failure, setFailure] = useState<string>();
  const chosenPlan = planId || plans.data?.[0]?.id || '';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    if (!chosenPlan || !periodEnd) {
      setFailure('Escolha o plano e o fim do período.');
      return;
    }
    try {
      await actions.subscribe.mutateAsync({
        planId: chosenPlan,
        status,
        currentPeriodEnd: periodEndIso(periodEnd),
      });
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível abrir a assinatura.'));
    }
  };

  if (plans.data && plans.data.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nenhum plano no catálogo. Crie um em <Link href="/plataforma/planos">Planos</Link>.
      </p>
    );
  }
  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3" noValidate>
      <p className="text-sm text-muted-foreground">Sem assinatura aberta.</p>
      {failure ? <Alert tone="error">{failure}</Alert> : null}
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Plano" htmlFor="subscription-plan">
          <Select
            id="subscription-plan"
            className="w-56"
            value={chosenPlan}
            onChange={(event) => setPlanId(event.target.value)}
          >
            {(plans.data ?? []).map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Começa como" htmlFor="subscription-status">
          <Select
            id="subscription-status"
            className="w-40"
            value={status}
            onChange={(event) => setStatus(event.target.value as 'TRIALING' | 'ACTIVE')}
          >
            <option value="TRIALING">{SUBSCRIPTION_STATUS.TRIALING.label}</option>
            <option value="ACTIVE">{SUBSCRIPTION_STATUS.ACTIVE.label}</option>
          </Select>
        </Field>
        <Field label="Fim do período" htmlFor="subscription-end">
          <Input
            id="subscription-end"
            type="date"
            className="w-44"
            value={periodEnd}
            onChange={(event) => setPeriodEnd(event.target.value)}
          />
        </Field>
        <Button type="submit" loading={actions.subscribe.isPending}>
          Abrir assinatura
        </Button>
      </div>
    </form>
  );
}

function CurrentSubscription({
  subscription,
  actions,
}: {
  subscription: TenantSubscription;
  actions: Actions;
}) {
  const next = nextSubscriptionStatuses(subscription.status);
  const [status, setStatus] = useState<SubscriptionStatus | ''>('');
  const [periodEnd, setPeriodEnd] = useState(periodEndDate(subscription.currentPeriodEnd));
  const [failure, setFailure] = useState<string>();
  const badge = SUBSCRIPTION_STATUS[subscription.status];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    try {
      await actions.updateSubscription.mutateAsync({
        id: subscription.id,
        ...(status ? { status } : {}),
        currentPeriodEnd: periodEndIso(periodEnd),
      });
      setStatus('');
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível registrar.'));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium">{subscription.planName}</p>
        <Badge tone={badge.tone}>{badge.label}</Badge>
        <span className="text-sm text-muted-foreground">
          até {formatDate(subscription.currentPeriodEnd, PLATFORM_TIME_ZONE)}
        </span>
      </div>
      {next.length > 0 ? (
        <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3" noValidate>
          <p className="text-sm text-muted-foreground">
            A cobrança é externa: registre aqui o que o provedor informou.
          </p>
          {failure ? <Alert tone="error">{failure}</Alert> : null}
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Nova situação" htmlFor="subscription-next">
              <Select
                id="subscription-next"
                className="w-44"
                value={status}
                onChange={(event) => setStatus(event.target.value as SubscriptionStatus | '')}
              >
                <option value="">Manter {badge.label.toLowerCase()}</option>
                {next.map((item) => (
                  <option key={item} value={item}>
                    {SUBSCRIPTION_STATUS[item].label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Fim do período" htmlFor="subscription-period">
              <Input
                id="subscription-period"
                type="date"
                className="w-44"
                value={periodEnd}
                onChange={(event) => setPeriodEnd(event.target.value)}
              />
            </Field>
            <Button type="submit" loading={actions.updateSubscription.isPending}>
              Registrar
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function InviteManager({ condominiumId, actions }: { condominiumId: string; actions: Actions }) {
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [cpf, setCpf] = useState('');
  const [failure, setFailure] = useState<string>();
  const [link, setLink] = useState<string>();
  const [emailedTo, setEmailedTo] = useState<string>();
  const [copied, setCopied] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    if (fullName.trim().length < 2 || !EMAIL.test(email.trim())) {
      setFailure('Informe o nome completo e um email válido.');
      return;
    }
    if (!isValidCpf(cpf)) {
      setFailure('Informe um CPF válido: todo acesso ao app tem CPF.');
      return;
    }
    try {
      const invitation = await actions.inviteManager.mutateAsync({
        condominiumId,
        fullName: fullName.trim(),
        email: email.trim(),
        cpf: onlyDigits(cpf),
      });
      setLink(invitationLink(window.location.origin, invitation.token));
      setEmailedTo(invitation.emailSent ? email.trim() : undefined);
      setOpen(false);
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível convidar.'));
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link ?? '');
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {link ? (
        <Alert tone="success">
          <div className="flex flex-col gap-2">
            <p>
              {emailedTo
                ? `Convite do administrador criado e enviado para ${emailedTo}. Se o email não chegar, envie o link: ele só aparece agora.`
                : 'Convite do administrador criado. Envie o link: ele só aparece agora.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Input
                aria-label="Link do convite do administrador"
                readOnly
                value={link}
                className="min-w-0 flex-1 font-mono text-xs"
                onFocus={(event) => event.target.select()}
              />
              <Button variant="secondary" onClick={() => void copy()}>
                <Copy aria-hidden className="h-4 w-4" />
                {copied ? 'Copiado' : 'Copiar link'}
              </Button>
            </div>
          </div>
        </Alert>
      ) : null}
      {open ? (
        <form
          onSubmit={(event) => void submit(event)}
          className="flex flex-col gap-3 rounded-lg border border-border p-3"
          noValidate
        >
          {failure ? <Alert tone="error">{failure}</Alert> : null}
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Nome do administrador" htmlFor={`manager-name-${condominiumId}`}>
              <Input
                id={`manager-name-${condominiumId}`}
                className="w-56"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
              />
            </Field>
            <Field label="Email do administrador" htmlFor={`manager-email-${condominiumId}`}>
              <Input
                id={`manager-email-${condominiumId}`}
                type="email"
                className="w-64"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
            <Field label="CPF do administrador" htmlFor={`manager-cpf-${condominiumId}`}>
              <MaskedInput
                id={`manager-cpf-${condominiumId}`}
                inputMode="numeric"
                placeholder="000.000.000-00"
                className="w-44"
                mask={maskCpf}
                value={cpf}
                onValueChange={setCpf}
              />
            </Field>
            <Button type="submit" size="sm" loading={actions.inviteManager.isPending}>
              Enviar convite
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <Button size="sm" variant="secondary" className="self-start" onClick={() => setOpen(true)}>
          Convidar administrador
        </Button>
      )}
    </div>
  );
}

function TextField({
  id,
  label,
  value,
  onChange,
  hint,
  error,
  mask,
  placeholder,
  inputMode,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  mask?: Mask;
  placeholder?: string;
  inputMode?: 'numeric' | 'tel' | 'email';
}) {
  return (
    <Field label={label} htmlFor={id} hint={hint} error={error}>
      {mask ? (
        <MaskedInput
          id={id}
          mask={mask}
          inputMode={inputMode}
          placeholder={placeholder}
          value={value}
          aria-invalid={Boolean(error)}
          onValueChange={onChange}
        />
      ) : (
        <Input
          id={id}
          inputMode={inputMode}
          placeholder={placeholder}
          value={value}
          aria-invalid={Boolean(error)}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  );
}

const EMPTY_CONDOMINIUM = {
  name: '',
  legalName: '',
  document: '',
  street: '',
  number: '',
  complement: '',
  district: '',
  city: '',
  state: '',
  zipCode: '',
  phone: '',
  email: '',
  timezone: 'America/Sao_Paulo',
};

type CondominiumErrors = Partial<
  Record<'document' | 'state' | 'zipCode' | 'phone' | 'email', string>
>;

// Mesmas regras dos value objects da API (CNPJ com dígito verificador, UF, CEP de 8 dígitos e
// telefone com DDD), para o erro aparecer no campo antes do envio.
function condominiumErrors(values: typeof EMPTY_CONDOMINIUM): CondominiumErrors {
  const email = values.email.trim();
  return {
    document:
      values.document && !isValidCnpj(values.document)
        ? 'CNPJ inválido. Confira os números.'
        : undefined,
    state: values.state && !UFS.includes(values.state) ? 'UF inválida.' : undefined,
    zipCode: values.zipCode && !isValidCep(values.zipCode) ? 'O CEP tem 8 dígitos.' : undefined,
    phone: values.phone && !isValidPhone(values.phone) ? 'Informe o telefone com DDD.' : undefined,
    email: email && !EMAIL.test(email) ? 'Email inválido.' : undefined,
  };
}

function NewCondominiumForm({ tenantId, actions }: { tenantId: string; actions: Actions }) {
  const [values, setValues] = useState(EMPTY_CONDOMINIUM);
  const [errors, setErrors] = useState<CondominiumErrors>({});
  const [failure, setFailure] = useState<string>();
  const set = (key: keyof typeof EMPTY_CONDOMINIUM) => (value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fail = (message: string) => {
      setFailure(message);
      focusFirstError(form);
    };
    setFailure(undefined);
    const required = [
      'name',
      'legalName',
      'document',
      'street',
      'number',
      'district',
      'city',
      'state',
      'zipCode',
    ] as const;
    const next = condominiumErrors(values);
    setErrors(next);
    if (required.some((key) => !values[key].trim())) {
      fail('Preencha nome, razão social, CNPJ e o endereço completo.');
      return;
    }
    if (Object.values(next).some(Boolean)) {
      fail('Confira os campos destacados.');
      return;
    }
    const condominium: NewCondominium = {
      tenantId,
      name: values.name.trim(),
      legalName: values.legalName.trim(),
      document: onlyDigits(values.document),
      address: {
        street: values.street.trim(),
        number: values.number.trim(),
        ...(values.complement.trim() ? { complement: values.complement.trim() } : {}),
        district: values.district.trim(),
        city: values.city.trim(),
        state: values.state,
        zipCode: onlyDigits(values.zipCode),
      },
      ...(values.phone ? { phone: onlyDigits(values.phone) } : {}),
      ...(values.email.trim() ? { email: values.email.trim() } : {}),
      timezone: values.timezone,
    };
    try {
      await actions.createCondominium.mutateAsync(condominium);
      setValues(EMPTY_CONDOMINIUM);
      setErrors({});
    } catch (error) {
      fail(errorMessage(error, 'Não foi possível criar o condomínio.'));
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4" noValidate>
      <CardTitle>Novo condomínio</CardTitle>
      {failure ? <Alert tone="error">{failure}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="condo-name" label="Nome" value={values.name} onChange={set('name')} />
        <TextField
          id="condo-legal-name"
          label="Razão social"
          value={values.legalName}
          onChange={set('legalName')}
        />
        <TextField
          id="condo-document"
          label="CNPJ"
          inputMode="numeric"
          placeholder="00.000.000/0000-00"
          mask={maskCnpj}
          error={errors.document}
          value={values.document}
          onChange={set('document')}
        />
        <Field label="Fuso horário" htmlFor="condo-timezone">
          <Select
            id="condo-timezone"
            value={values.timezone}
            onChange={(event) => set('timezone')(event.target.value)}
          >
            {TIMEZONES.map((zone) => (
              <option key={zone.value} value={zone.value}>
                {zone.label}
              </option>
            ))}
          </Select>
        </Field>
        <TextField id="condo-street" label="Rua" value={values.street} onChange={set('street')} />
        <TextField
          id="condo-number"
          label="Número"
          value={values.number}
          onChange={set('number')}
        />
        <TextField
          id="condo-complement"
          label="Complemento"
          hint="Opcional."
          value={values.complement}
          onChange={set('complement')}
        />
        <TextField
          id="condo-district"
          label="Bairro"
          value={values.district}
          onChange={set('district')}
        />
        <TextField id="condo-city" label="Cidade" value={values.city} onChange={set('city')} />
        <TextField
          id="condo-state"
          label="UF"
          placeholder="SP"
          mask={maskUf}
          error={errors.state}
          value={values.state}
          onChange={set('state')}
        />
        <TextField
          id="condo-zip"
          label="CEP"
          inputMode="numeric"
          placeholder="00000-000"
          mask={maskCep}
          error={errors.zipCode}
          value={values.zipCode}
          onChange={set('zipCode')}
        />
        <TextField
          id="condo-phone"
          label="Telefone"
          hint="Opcional."
          inputMode="tel"
          placeholder="(00) 0000-0000"
          mask={maskPhone}
          error={errors.phone}
          value={values.phone}
          onChange={set('phone')}
        />
        <TextField
          id="condo-email"
          label="Email do condomínio"
          hint="Opcional."
          inputMode="email"
          error={errors.email}
          value={values.email}
          onChange={set('email')}
        />
      </div>
      <Button type="submit" className="self-start" loading={actions.createCondominium.isPending}>
        {actions.createCondominium.isPending ? 'Criando...' : 'Criar condomínio'}
      </Button>
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardTitle className="mb-3">{title}</CardTitle>
      {children}
    </Card>
  );
}

export function ClientDetail({ id }: { id: string }) {
  const tenant = useTenant(id);
  const actions = useTenantActions(id);

  if (tenant.isPending) return <LoadingState />;
  if (tenant.error || !tenant.data) {
    return (
      <RetryAlert message={errorMessage(tenant.error)} onRetry={() => void tenant.refetch()} />
    );
  }

  const data = tenant.data;
  const status = TENANT_STATUS[data.status];
  const active = data.status === 'ACTIVE';
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <Link href="/plataforma/clientes" className="text-sm text-primary hover:underline">
          Voltar para clientes
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{data.name}</h1>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <StatusActions tenant={data} actions={actions} />
      </div>

      <Section title="Assinatura">
        {data.subscription ? (
          <CurrentSubscription
            key={`${data.subscription.id}-${data.subscription.status}-${data.subscription.currentPeriodEnd}`}
            subscription={data.subscription}
            actions={actions}
          />
        ) : data.status === 'CANCELLED' ? (
          <p className="text-sm text-muted-foreground">Cliente cancelado, sem assinatura.</p>
        ) : (
          <OpenSubscription actions={actions} />
        )}
      </Section>

      <Section title="Condomínios">
        {data.condominiums.length > 0 ? (
          <ul aria-label="Condomínios do cliente" className="mb-2 divide-y divide-border">
            {data.condominiums.map((condominium) => (
              <li key={condominium.id} className="flex flex-col gap-2 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{condominium.name}</p>
                  <Badge tone={condominium.status === 'ACTIVE' ? 'success' : 'neutral'}>
                    {condominium.status === 'ACTIVE' ? 'Ativo' : 'Inativo'}
                  </Badge>
                </div>
                {active ? <InviteManager condominiumId={condominium.id} actions={actions} /> : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState>Nenhum condomínio ainda.</EmptyState>
        )}
      </Section>

      {active ? (
        <Card>
          <NewCondominiumForm tenantId={data.id} actions={actions} />
        </Card>
      ) : null}
    </div>
  );
}
