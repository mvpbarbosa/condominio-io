'use client';

import { Minus, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form';
import { MaskedInput } from '@/components/ui/masked-input';
import { Alert, Card, CardTitle, LoadingState, RetryAlert } from '@/components/ui/surface';
import { ApiError, errorMessage } from '@/lib/api/client';
import {
  policyMessage,
  useAvailability,
  useCreateReservation,
  useSpaces,
  useUnitOptions,
} from '@/lib/api/reservations';
import { useCondominium } from '@/lib/condominium-context';
import { focusFirstError } from '@/lib/focus-error';
import { formatTime } from '@/lib/format';
import { isValidPhone, isValidPlate, maskPhone, maskPlate, onlyDigits } from '@/lib/masks';
import { showToast } from '@/lib/toast';
import { cn } from '@/lib/utils';

interface Guest {
  name: string;
  phone: string;
}

interface Vehicle {
  plate: string;
  model: string;
}

// "Hoje" no fuso do condomínio, no formato do input de data (ADR-0013).
function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
}

export function NewReservationForm() {
  const router = useRouter();
  const { me, membership, can } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const timeZone = membership?.timezone ?? 'America/Sao_Paulo';
  const manages = can('reservation.approve');

  const [spaceId, setSpaceId] = useState('');
  const [date, setDate] = useState(() => todayIn(timeZone));
  const [slotStart, setSlotStart] = useState('');
  const [unitId, setUnitId] = useState('');
  const [guests, setGuests] = useState<Guest[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [failure, setFailure] = useState<string>();

  const spaces = useSpaces(condominiumId);
  const units = useUnitOptions(condominiumId, me.person.id, manages);
  const availability = useAvailability(condominiumId, spaceId || undefined, date || undefined);
  const create = useCreateReservation(condominiumId);

  const activeSpaces = spaces.data?.filter((space) => space.status === 'ACTIVE') ?? [];
  const space = activeSpaces.find((item) => item.id === spaceId);
  const slots = availability.data?.slots ?? [];
  const chosenUnit = unitId || units.data?.[0]?.id || '';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fail = (message: string) => {
      setFailure(message);
      focusFirstError(form);
    };
    setFailure(undefined);
    const slot = slots.find((item) => item.startAt === slotStart);
    if (!space || !slot || !chosenUnit) {
      fail('Escolha o espaço, o horário e a unidade.');
      return;
    }
    if (guests.some((guest) => guest.phone && !isValidPhone(guest.phone))) {
      fail('Confira o telefone dos convidados: use DDD e número, como (11) 91234-5678.');
      return;
    }
    if (vehicles.some((vehicle) => vehicle.plate && !isValidPlate(vehicle.plate))) {
      fail('Confira as placas dos veículos: use o formato ABC1234 ou ABC1D23.');
      return;
    }
    try {
      await create.mutateAsync({
        spaceId: space.id,
        unitId: chosenUnit,
        startAt: slot.startAt,
        endAt: slot.endAt,
        guests: guests
          .filter((guest) => guest.name.trim())
          .map((guest) => ({
            name: guest.name.trim(),
            phone: guest.phone ? onlyDigits(guest.phone) : undefined,
          })),
        visitorVehicles: vehicles
          .filter((vehicle) => vehicle.plate)
          .map((vehicle) => ({
            plate: vehicle.plate,
            model: vehicle.model.trim() || undefined,
          })),
      });
      showToast(space.approvalRequired ? 'Reserva enviada para aprovação.' : 'Reserva confirmada.');
      router.push('/reservas');
    } catch (error) {
      fail(
        error instanceof ApiError && error.code === 'RESERVATION_POLICY_VIOLATION'
          ? policyMessage(error.details, error.message)
          : errorMessage(error, 'Não foi possível reservar agora.'),
      );
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Nova reserva</h1>
      {failure ? <Alert tone="error">{failure}</Alert> : null}
      {spaces.error || units.error ? (
        <RetryAlert
          message={errorMessage(spaces.error ?? units.error)}
          onRetry={() => {
            void spaces.refetch();
            void units.refetch();
          }}
        />
      ) : null}

      <Card className="flex flex-col gap-4">
        <CardTitle>Espaço e data</CardTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Espaço" htmlFor="space">
            <Select
              id="space"
              value={spaceId}
              onChange={(event) => {
                setSpaceId(event.target.value);
                setSlotStart('');
              }}
            >
              <option value="">Escolha um espaço</option>
              {activeSpaces.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Data" htmlFor="date">
            <Input
              id="date"
              type="date"
              min={todayIn(timeZone)}
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                setSlotStart('');
              }}
            />
          </Field>
        </div>
        {space ? (
          <p className="text-sm text-muted-foreground">
            Até {space.guestLimit} convidado(s).{' '}
            {space.approvalRequired
              ? 'A reserva fica aguardando aprovação do síndico.'
              : 'A reserva é confirmada na hora.'}
          </p>
        ) : null}
      </Card>

      {space ? (
        <Card className="flex flex-col gap-3">
          <CardTitle>Horário</CardTitle>
          {availability.isPending ? (
            <LoadingState>Carregando horários...</LoadingState>
          ) : availability.error ? (
            <RetryAlert
              message={errorMessage(availability.error)}
              onRetry={() => void availability.refetch()}
            />
          ) : slots.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum horário livre nesta data.</p>
          ) : (
            <div role="radiogroup" aria-label="Horários livres" className="flex flex-wrap gap-2">
              {slots.map((slot) => {
                const label = `${formatTime(slot.startAt, timeZone)} às ${formatTime(slot.endAt, timeZone)}`;
                const selected = slotStart === slot.startAt;
                return (
                  <button
                    key={slot.startAt}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setSlotStart(slot.startAt)}
                    className={cn(
                      'rounded-lg border px-3 py-2 text-sm',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-card hover:bg-muted',
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      ) : null}

      <Card className="flex flex-col gap-4">
        <CardTitle>Unidade, convidados e veículos</CardTitle>
        <Field label="Unidade" htmlFor="unit">
          <Select id="unit" value={chosenUnit} onChange={(event) => setUnitId(event.target.value)}>
            {(units.data ?? []).map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.label}
              </option>
            ))}
          </Select>
        </Field>
        {units.data && units.data.length === 0 ? (
          <Alert>Você ainda não tem vínculo com uma unidade deste condomínio.</Alert>
        ) : null}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Convidados</legend>
          {guests.map((guest, index) => (
            <div key={index} className="flex gap-2">
              <Input
                aria-label={`Nome do convidado ${index + 1}`}
                placeholder="Nome"
                value={guest.name}
                onChange={(event) =>
                  setGuests(
                    guests.map((item, i) =>
                      i === index ? { ...item, name: event.target.value } : item,
                    ),
                  )
                }
              />
              <MaskedInput
                aria-label={`Telefone do convidado ${index + 1}`}
                type="tel"
                inputMode="tel"
                placeholder="Telefone (opcional)"
                mask={maskPhone}
                value={guest.phone}
                onValueChange={(phone) =>
                  setGuests(guests.map((item, i) => (i === index ? { ...item, phone } : item)))
                }
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remover convidado ${index + 1}`}
                onClick={() => setGuests(guests.filter((_, i) => i !== index))}
              >
                <Minus aria-hidden className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            size="sm"
            className="self-start"
            disabled={space ? guests.length >= space.guestLimit : false}
            onClick={() => setGuests([...guests, { name: '', phone: '' }])}
          >
            <Plus aria-hidden className="h-4 w-4" />
            Adicionar convidado
          </Button>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Veículos de visitantes</legend>
          {vehicles.map((vehicle, index) => (
            <div key={index} className="flex gap-2">
              <MaskedInput
                aria-label={`Placa do veículo ${index + 1}`}
                className="font-mono uppercase"
                placeholder="Placa"
                autoComplete="off"
                mask={maskPlate}
                value={vehicle.plate}
                onValueChange={(plate) =>
                  setVehicles(vehicles.map((item, i) => (i === index ? { ...item, plate } : item)))
                }
              />
              <Input
                aria-label={`Modelo do veículo ${index + 1}`}
                placeholder="Modelo (opcional)"
                value={vehicle.model}
                onChange={(event) =>
                  setVehicles(
                    vehicles.map((item, i) =>
                      i === index ? { ...item, model: event.target.value } : item,
                    ),
                  )
                }
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remover veículo ${index + 1}`}
                onClick={() => setVehicles(vehicles.filter((_, i) => i !== index))}
              >
                <Minus aria-hidden className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            size="sm"
            className="self-start"
            onClick={() => setVehicles([...vehicles, { plate: '', model: '' }])}
          >
            <Plus aria-hidden className="h-4 w-4" />
            Adicionar veículo
          </Button>
        </fieldset>
      </Card>

      <div className="flex gap-3">
        <Button type="submit" loading={create.isPending} disabled={!slotStart || !chosenUnit}>
          {create.isPending ? 'Reservando...' : 'Reservar'}
        </Button>
        <Button variant="secondary" onClick={() => router.push('/reservas')}>
          Voltar
        </Button>
      </div>
    </form>
  );
}
