'use client';

import { type FormEvent, type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, Select } from '@/components/ui/form';
import { MaskedInput } from '@/components/ui/masked-input';
import { Alert, Card, CardTitle } from '@/components/ui/surface';
import { ApiError, errorMessage } from '@/lib/api/client';
import { maskInteger, maskMoney } from '@/lib/masks';
import {
  DURATIONS,
  durationLabel,
  formFieldOf,
  type NewSpace,
  slotsInDay,
  SPACE_TYPES,
  spaceTypeLabel,
  type SpaceFormErrors,
  type SpaceFormValues,
  toNewSpace,
  WEEKDAYS,
} from '@/lib/space-form';

type NumberField =
  | 'capacity'
  | 'guestLimit'
  | 'minimumAdvanceHours'
  | 'maximumAdvanceDays'
  | 'cancellationHours'
  | 'reservationLimit';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardTitle className="mb-4">{title}</CardTitle>
      <div className="flex flex-col gap-4">{children}</div>
    </Card>
  );
}

// Capacidade, convidados e limite são sempre inteiros. Horas e dias podem chegar com fração de um
// valor que não fecha em unidades inteiras (valuesFromSpace): o campo mantém a vírgula ou o ponto
// para a validação pedir a correção, em vez de o número mudar sozinho.
const COUNT_MASK = maskInteger(5);

function periodMask(value: string): string {
  return value.replace(/[^\d.,]/g, '').slice(0, 7);
}

// Formulário longo: o erro de validação pode estar fora da tela quando a pessoa clica em salvar.
function focusFirstError(form: Element): void {
  requestAnimationFrame(() => {
    const target =
      form.querySelector<HTMLElement>('[aria-invalid="true"]') ??
      form.querySelector<HTMLElement>('[role="alert"]');
    target?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    if (target instanceof HTMLInputElement) target.focus({ preventScroll: true });
  });
}

function apiErrors(error: unknown): SpaceFormErrors {
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) return {};
  const errors: SpaceFormErrors = {};
  for (const detail of error.details as { field?: unknown }[]) {
    const field = typeof detail.field === 'string' ? formFieldOf(detail.field) : undefined;
    if (field) errors[field] = 'Valor fora do permitido.';
  }
  return errors;
}

export function SpaceForm({
  initial,
  submitLabel,
  pendingLabel,
  editing = false,
  scheduleLocked = false,
  onSubmit,
  onCancel,
}: {
  initial: SpaceFormValues;
  submitLabel: string;
  pendingLabel: string;
  // Editando, limite e taxa em branco mantêm o valor atual: a API não remove regra opcional.
  editing?: boolean;
  // Grade com mais de um horário no mesmo dia não cabe no formulário e fica como está.
  scheduleLocked?: boolean;
  onSubmit: (space: NewSpace) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<SpaceFormValues>(initial);
  const [errors, setErrors] = useState<SpaceFormErrors>({});
  const [failure, setFailure] = useState<string>();
  const [pending, setPending] = useState(false);
  const duration = Number(values.duration);
  const types = SPACE_TYPES.some((type) => type.value === values.type)
    ? SPACE_TYPES
    : [...SPACE_TYPES, { value: values.type, label: spaceTypeLabel(values.type) }];
  const durations = DURATIONS.some((item) => item.minutes === duration)
    ? DURATIONS
    : [...DURATIONS, { minutes: duration, label: durationLabel(duration) }];

  const set = <K extends keyof SpaceFormValues>(key: K, value: SpaceFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));
  const setDay = (weekday: number, change: Partial<SpaceFormValues['schedule'][number]>) =>
    setValues((current) => ({
      ...current,
      schedule: current.schedule.map((day, index) =>
        index === weekday ? { ...day, ...change } : day,
      ),
    }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    const result = toNewSpace(values);
    setErrors(result.errors);
    if (!result.space) {
      setFailure('Confira os campos destacados.');
      focusFirstError(event.currentTarget);
      return;
    }
    const form = event.currentTarget;
    setPending(true);
    try {
      await onSubmit(result.space);
    } catch (error) {
      setErrors(apiErrors(error));
      setFailure(errorMessage(error, 'Não foi possível salvar o espaço.'));
      focusFirstError(form);
    } finally {
      setPending(false);
    }
  };

  const number = (
    key: NumberField,
    id: string,
    label: string,
    hint?: string,
    mask: (value: string) => string = periodMask,
  ) => (
    <Field label={label} htmlFor={id} error={errors[key]} hint={hint}>
      <MaskedInput
        id={id}
        inputMode="numeric"
        mask={mask}
        value={values[key]}
        aria-invalid={Boolean(errors[key])}
        onValueChange={(value) => set(key, value)}
      />
    </Field>
  );

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-5" noValidate>
      {failure ? <Alert tone="error">{failure}</Alert> : null}

      <Section title="Espaço">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome" htmlFor="space-name" error={errors.name}>
            <Input
              id="space-name"
              value={values.name}
              aria-invalid={Boolean(errors.name)}
              onChange={(event) => set('name', event.target.value)}
            />
          </Field>
          <Field label="Tipo" htmlFor="space-type" error={errors.type}>
            <Select
              id="space-type"
              value={values.type}
              onChange={(event) => set('type', event.target.value)}
            >
              {types.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </Select>
          </Field>
          {number('capacity', 'space-capacity', 'Capacidade (pessoas)', undefined, COUNT_MASK)}
          {number(
            'guestLimit',
            'space-guests',
            'Limite de convidados por reserva',
            undefined,
            COUNT_MASK,
          )}
        </div>
      </Section>

      <Section title="Reserva">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Duração de cada reserva"
            htmlFor="space-duration"
            error={errors.duration}
            hint="Os horários partem da abertura, em blocos desta duração."
          >
            <Select
              id="space-duration"
              value={values.duration}
              onChange={(event) => set('duration', event.target.value)}
            >
              {durations.map((item) => (
                <option key={item.minutes} value={String(item.minutes)}>
                  {item.label}
                </option>
              ))}
            </Select>
          </Field>
          {number(
            'reservationLimit',
            'space-limit',
            'Reservas por unidade no mês',
            editing ? 'Em branco, mantém o limite atual.' : 'Em branco, sem limite.',
            COUNT_MASK,
          )}
          {number('minimumAdvanceHours', 'space-min-advance', 'Antecedência mínima (horas)')}
          {number('maximumAdvanceDays', 'space-max-advance', 'Antecedência máxima (dias)')}
          <Field
            label="Taxa (R$)"
            htmlFor="space-fee"
            error={errors.fee}
            hint={
              editing
                ? 'Em branco, mantém a taxa atual. Só referência: a cobrança é fora do sistema.'
                : 'Só referência: a cobrança acontece fora do sistema.'
            }
          >
            <MaskedInput
              id="space-fee"
              inputMode="numeric"
              placeholder="0,00"
              mask={maskMoney}
              value={values.fee}
              aria-invalid={Boolean(errors.fee)}
              onValueChange={(value) => set('fee', value)}
            />
          </Field>
        </div>
        <Checkbox
          label="Reserva precisa de aprovação da administração"
          checked={values.approvalRequired}
          onChange={(event) => set('approvalRequired', event.target.checked)}
        />
      </Section>

      <Section title="Cancelamento">
        <Checkbox
          label="Quem reservou pode cancelar"
          checked={values.allowCancellation}
          onChange={(event) => set('allowCancellation', event.target.checked)}
        />
        {values.allowCancellation
          ? number(
              'cancellationHours',
              'space-cancellation',
              'Antecedência mínima para cancelar (horas)',
            )
          : null}
      </Section>

      <Section title="Funcionamento">
        {scheduleLocked ? (
          <Alert>
            Algum dia tem mais de um horário de funcionamento, o que este formulário não mostra. A
            grade continua como está.
          </Alert>
        ) : (
          <>
            {errors.schedule ? <Alert tone="error">{errors.schedule}</Alert> : null}
            <ul className="flex flex-col gap-3">
              {values.schedule.map((day, weekday) => {
                const slots = slotsInDay(day, duration);
                return (
                  <li
                    key={WEEKDAYS[weekday]}
                    className="flex flex-wrap items-center gap-x-3 gap-y-2"
                  >
                    <Checkbox
                      className="w-28"
                      label={WEEKDAYS[weekday]}
                      checked={day.open}
                      onChange={(event) => setDay(weekday, { open: event.target.checked })}
                    />
                    {day.open ? (
                      <div className="flex basis-full flex-wrap items-center gap-2 sm:basis-auto">
                        <Input
                          type="time"
                          aria-label={`Abertura de ${WEEKDAYS[weekday]}`}
                          className="w-32"
                          value={day.startTime}
                          onChange={(event) => setDay(weekday, { startTime: event.target.value })}
                        />
                        <span className="text-sm text-muted-foreground">às</span>
                        <Input
                          type="time"
                          aria-label={`Fechamento de ${WEEKDAYS[weekday]}`}
                          className="w-32"
                          value={day.endTime}
                          onChange={(event) => setDay(weekday, { endTime: event.target.value })}
                        />
                        <span className="text-sm text-muted-foreground">
                          {slots === 0
                            ? 'Nenhum horário'
                            : `${slots} horário(s) de ${durationLabel(duration).toLowerCase()}`}
                        </span>
                      </div>
                    ) : (
                      <span className="text-sm text-muted-foreground">Fechado</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Section>

      <div className="flex gap-3">
        <Button type="submit" loading={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
