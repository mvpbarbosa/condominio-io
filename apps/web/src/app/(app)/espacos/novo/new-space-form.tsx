'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, Select } from '@/components/ui/form';
import { Alert, Card, CardTitle } from '@/components/ui/surface';
import { useSpaceActions } from '@/lib/api/admin';
import { ApiError, errorMessage } from '@/lib/api/client';
import { useCondominium } from '@/lib/condominium-context';
import {
  DURATIONS,
  durationLabel,
  emptySpaceForm,
  formFieldOf,
  slotsInDay,
  SPACE_TYPES,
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

function apiErrors(error: unknown): SpaceFormErrors {
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) return {};
  const errors: SpaceFormErrors = {};
  for (const detail of error.details as { field?: unknown }[]) {
    const field = typeof detail.field === 'string' ? formFieldOf(detail.field) : undefined;
    if (field) errors[field] = 'Valor fora do permitido.';
  }
  return errors;
}

export function NewSpaceForm() {
  const router = useRouter();
  const { membership } = useCondominium();
  const { create } = useSpaceActions(membership?.condominiumId);
  const [values, setValues] = useState<SpaceFormValues>(emptySpaceForm);
  const [errors, setErrors] = useState<SpaceFormErrors>({});
  const [failure, setFailure] = useState<string>();
  const duration = Number(values.duration);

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
      return;
    }
    try {
      await create.mutateAsync(result.space);
      router.push('/espacos');
    } catch (error) {
      setErrors(apiErrors(error));
      setFailure(errorMessage(error, 'Não foi possível criar o espaço.'));
    }
  };

  const number = (key: NumberField, id: string, label: string, hint?: string) => (
    <Field label={label} htmlFor={id} error={errors[key]} hint={hint}>
      <Input
        id={id}
        inputMode="numeric"
        value={values[key]}
        aria-invalid={Boolean(errors[key])}
        onChange={(event) => set(key, event.target.value)}
      />
    </Field>
  );

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-5" noValidate>
      <h1 className="text-2xl font-semibold">Novo espaço</h1>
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
              {SPACE_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </Select>
          </Field>
          {number('capacity', 'space-capacity', 'Capacidade (pessoas)')}
          {number('guestLimit', 'space-guests', 'Limite de convidados por reserva')}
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
              {DURATIONS.map((item) => (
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
            'Em branco, sem limite.',
          )}
          {number('minimumAdvanceHours', 'space-min-advance', 'Antecedência mínima (horas)')}
          {number('maximumAdvanceDays', 'space-max-advance', 'Antecedência máxima (dias)')}
          <Field
            label="Taxa (R$)"
            htmlFor="space-fee"
            error={errors.fee}
            hint="Só referência: a cobrança acontece fora do sistema."
          >
            <Input
              id="space-fee"
              inputMode="decimal"
              value={values.fee}
              aria-invalid={Boolean(errors.fee)}
              onChange={(event) => set('fee', event.target.value)}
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
        {errors.schedule ? <Alert tone="error">{errors.schedule}</Alert> : null}
        <ul className="flex flex-col gap-3">
          {values.schedule.map((day, weekday) => {
            const slots = slotsInDay(day, duration);
            return (
              <li key={WEEKDAYS[weekday]} className="flex flex-wrap items-center gap-x-3 gap-y-2">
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
      </Section>

      <div className="flex gap-3">
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? 'Criando...' : 'Criar espaço'}
        </Button>
        <Button variant="secondary" onClick={() => router.push('/espacos')}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
