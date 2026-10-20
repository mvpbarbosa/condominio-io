'use client';

import { Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form';
import { MaskedInput } from '@/components/ui/masked-input';
import { Alert, Card, CardTitle, ListStatus, RetryAlert } from '@/components/ui/surface';
import { errorMessage } from '@/lib/api/client';
import { type Vehicle, useVehicleActions, useVehicles } from '@/lib/api/community';
import { useUnitOptions } from '@/lib/api/reservations';
import { useCondominium } from '@/lib/condominium-context';
import { isValidPlate, maskPlate } from '@/lib/masks';

function VehicleRow({
  vehicle,
  busy,
  onRemove,
}: {
  vehicle: Vehicle;
  busy: boolean;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-2.5">
      <div>
        <p className="font-mono font-medium">{vehicle.plate}</p>
        <p className="text-sm text-muted-foreground">
          {[vehicle.model, vehicle.color].filter(Boolean).join(' · ') || 'Sem descrição'}
        </p>
      </div>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">Remover este veículo?</span>
          <Button
            size="sm"
            variant="destructive"
            loading={busy}
            onClick={() => {
              onRemove();
              setConfirming(false);
            }}
          >
            Sim
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setConfirming(false)}>
            Não
          </Button>
        </div>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          aria-label={`Remover ${vehicle.plate}`}
          onClick={() => setConfirming(true)}
        >
          <Trash2 aria-hidden className="h-4 w-4" />
          Remover
        </Button>
      )}
    </li>
  );
}

export function VehiclesPage() {
  const { me, membership, can } = useCondominium();
  const condominiumId = membership?.condominiumId;
  // Quem gere moradores vê qualquer unidade; morador, só as unidades em que tem vínculo (RN-027).
  const units = useUnitOptions(condominiumId, me.person.id, can('resident.update'));
  const [chosen, setChosen] = useState('');
  const unitId = chosen || units.data?.[0]?.id;
  const vehicles = useVehicles(condominiumId, unitId);
  const { register, remove } = useVehicleActions(condominiumId, unitId);
  const [plate, setPlate] = useState('');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('');
  const [plateError, setPlateError] = useState<string>();
  const [failure, setFailure] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    const invalid = !isValidPlate(plate);
    setPlateError(
      !plate
        ? 'Informe a placa.'
        : invalid
          ? 'Placa incompleta. Use o formato ABC1234 ou ABC1D23.'
          : undefined,
    );
    if (invalid) return;
    try {
      await register.mutateAsync({
        plate,
        model: model.trim() || undefined,
        color: color.trim() || undefined,
      });
      setPlate('');
      setModel('');
      setColor('');
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível cadastrar.'));
    }
  };

  if (units.error) {
    return (
      <div className="flex flex-col gap-5">
        <h1 className="text-2xl font-semibold">Veículos</h1>
        <RetryAlert message={errorMessage(units.error)} onRetry={() => void units.refetch()} />
      </div>
    );
  }

  if (units.data && units.data.length === 0) {
    return (
      <div className="flex flex-col gap-5">
        <h1 className="text-2xl font-semibold">Veículos</h1>
        <Alert>Você ainda não tem vínculo com uma unidade deste condomínio.</Alert>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Veículos</h1>
      <Field label="Unidade" htmlFor="unit">
        <Select
          id="unit"
          className="max-w-xs"
          value={unitId ?? ''}
          onChange={(event) => setChosen(event.target.value)}
        >
          {(units.data ?? []).map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unit.label}
            </option>
          ))}
        </Select>
      </Field>

      {remove.error ? (
        <Alert tone="error">{errorMessage(remove.error, 'Não foi possível remover.')}</Alert>
      ) : null}
      {vehicles.error ? (
        <RetryAlert
          message={errorMessage(vehicles.error)}
          onRetry={() => void vehicles.refetch()}
        />
      ) : null}

      <Card>
        <CardTitle className="mb-3">Cadastrados</CardTitle>
        {vehicles.data && vehicles.data.length > 0 ? (
          <ul className="divide-y divide-border">
            {vehicles.data.map((vehicle) => (
              <VehicleRow
                key={vehicle.id}
                vehicle={vehicle}
                busy={remove.isPending}
                onRemove={() => remove.mutate(vehicle.id)}
              />
            ))}
          </ul>
        ) : (
          <ListStatus
            pending={vehicles.isPending}
            failed={Boolean(vehicles.error)}
            empty="Nenhum veículo nesta unidade."
          />
        )}
      </Card>

      {can('vehicle.create') ? (
        <Card>
          <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4" noValidate>
            <CardTitle>Cadastrar veículo</CardTitle>
            {failure ? <Alert tone="error">{failure}</Alert> : null}
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Placa" htmlFor="plate" error={plateError}>
                <MaskedInput
                  id="plate"
                  className="font-mono uppercase"
                  placeholder="ABC1D23"
                  autoComplete="off"
                  mask={maskPlate}
                  value={plate}
                  aria-invalid={Boolean(plateError)}
                  onValueChange={setPlate}
                />
              </Field>
              <Field label="Modelo" htmlFor="model">
                <Input
                  id="model"
                  maxLength={40}
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                />
              </Field>
              <Field label="Cor" htmlFor="color">
                <Input
                  id="color"
                  maxLength={40}
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                />
              </Field>
            </div>
            <Button type="submit" className="self-start" loading={register.isPending}>
              {register.isPending ? 'Cadastrando...' : 'Cadastrar'}
            </Button>
          </form>
        </Card>
      ) : null}
    </div>
  );
}
