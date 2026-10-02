'use client';

import { Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form';
import { Alert, Card, CardTitle, EmptyState } from '@/components/ui/surface';
import { ApiError } from '@/lib/api/client';
import { useVehicleActions, useVehicles } from '@/lib/api/community';
import { useUnitOptions } from '@/lib/api/reservations';
import { useCondominium } from '@/lib/condominium-context';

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
  const [failure, setFailure] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    if (!plate.trim()) {
      setFailure('Informe a placa.');
      return;
    }
    try {
      await register.mutateAsync({
        plate: plate.trim(),
        model: model.trim() || undefined,
        color: color.trim() || undefined,
      });
      setPlate('');
      setModel('');
      setColor('');
    } catch (error) {
      setFailure(
        error instanceof ApiError && error.code === 'VALIDATION_ERROR'
          ? 'Placa em formato inesperado. Use ABC1234 ou ABC1D23.'
          : error instanceof ApiError
            ? error.message
            : 'Não foi possível cadastrar.',
      );
    }
  };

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

      <Card>
        <CardTitle className="mb-3">Cadastrados</CardTitle>
        {vehicles.data && vehicles.data.length > 0 ? (
          <ul className="divide-y divide-border">
            {vehicles.data.map((vehicle) => (
              <li key={vehicle.id} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="font-mono font-medium">{vehicle.plate}</p>
                  <p className="text-sm text-muted-foreground">
                    {[vehicle.model, vehicle.color].filter(Boolean).join(' · ') || 'Sem descrição'}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={remove.isPending}
                  aria-label={`Remover ${vehicle.plate}`}
                  onClick={() => remove.mutate(vehicle.id)}
                >
                  <Trash2 aria-hidden className="h-4 w-4" />
                  Remover
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState>
            {vehicles.isPending ? 'Carregando...' : 'Nenhum veículo nesta unidade.'}
          </EmptyState>
        )}
      </Card>

      {can('vehicle.create') ? (
        <Card>
          <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
            <CardTitle>Cadastrar veículo</CardTitle>
            {failure ? <Alert tone="error">{failure}</Alert> : null}
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Placa" htmlFor="plate">
                <Input
                  id="plate"
                  value={plate}
                  onChange={(event) => setPlate(event.target.value)}
                />
              </Field>
              <Field label="Modelo" htmlFor="model">
                <Input
                  id="model"
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                />
              </Field>
              <Field label="Cor" htmlFor="color">
                <Input
                  id="color"
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                />
              </Field>
            </div>
            <Button type="submit" className="self-start" disabled={register.isPending}>
              {register.isPending ? 'Cadastrando...' : 'Cadastrar'}
            </Button>
          </form>
        </Card>
      ) : null}
    </div>
  );
}
