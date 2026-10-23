'use client';

import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form';
import { Alert, Badge, Card, CardTitle, ListStatus, RetryAlert } from '@/components/ui/surface';
import { errorMessage } from '@/lib/api/client';
import { type Named, useBlocks } from '@/lib/api/community';
import {
  type ParkingSpace,
  useParkingActions,
  useParkingSpaces,
  useStructureActions,
  useUnitRows,
} from '@/lib/api/people';
import { type UnitRow, unitLabel } from '@/lib/api/units';
import { useCondominium } from '@/lib/condominium-context';

function BlocksCard({ condominiumId, blocks }: { condominiumId?: string; blocks: Named[] }) {
  const { createBlock } = useStructureActions(condominiumId);
  const [name, setName] = useState('');
  const [failure, setFailure] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 40) {
      setFailure('Use de 1 a 40 caracteres.');
      return;
    }
    try {
      await createBlock.mutateAsync(trimmed);
      setName('');
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível criar o bloco.'));
    }
  };

  return (
    <Card>
      <CardTitle className="mb-3">Blocos</CardTitle>
      {blocks.length > 0 ? (
        <ul aria-label="Blocos" className="mb-4 flex flex-wrap gap-2">
          {blocks.map((block) => (
            <li key={block.id}>
              <Badge tone="primary">{block.name}</Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-4 text-sm text-muted-foreground">
          Nenhum bloco. Condomínio sem blocos pode criar as unidades direto.
        </p>
      )}
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3" noValidate>
        {failure ? <Alert tone="error">{failure}</Alert> : null}
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Nome do bloco" htmlFor="block-name">
            <Input
              id="block-name"
              className="w-56"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Button type="submit" loading={createBlock.isPending}>
            Criar bloco
          </Button>
        </div>
      </form>
    </Card>
  );
}

function UnitsCard({
  condominiumId,
  blocks,
  units,
  blockNames,
  loading,
}: {
  condominiumId?: string;
  blocks: Named[];
  units: UnitRow[];
  blockNames: Map<string, string>;
  loading: boolean;
}) {
  const { createUnit } = useStructureActions(condominiumId);
  const [filter, setFilter] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [blockId, setBlockId] = useState('');
  const [failure, setFailure] = useState<string>();
  const shown = filter ? units.filter((unit) => unit.blockId === filter) : units;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    const trimmed = identifier.trim();
    if (!trimmed || trimmed.length > 20) {
      setFailure('Use de 1 a 20 caracteres.');
      return;
    }
    try {
      await createUnit.mutateAsync({ identifier: trimmed, blockId: blockId || undefined });
      setIdentifier('');
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível criar a unidade.'));
    }
  };

  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <CardTitle>Unidades</CardTitle>
        {blocks.length > 0 ? (
          <Select
            aria-label="Filtrar por bloco"
            className="w-48"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="">Todos os blocos</option>
            {blocks.map((block) => (
              <option key={block.id} value={block.id}>
                {block.name}
              </option>
            ))}
          </Select>
        ) : null}
      </div>
      {shown.length > 0 ? (
        <ul aria-label="Unidades" className="mb-4 flex flex-wrap gap-2">
          {shown.map((unit) => (
            <li key={unit.id}>
              <Badge tone={unit.status === 'ACTIVE' ? 'neutral' : 'danger'}>
                {unitLabel(unit, blockNames)}
              </Badge>
            </li>
          ))}
        </ul>
      ) : (
        <ListStatus pending={loading} failed={false} empty="Nenhuma unidade." />
      )}
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3" noValidate>
        {failure ? <Alert tone="error">{failure}</Alert> : null}
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Identificação da unidade" htmlFor="unit-identifier">
            <Input
              id="unit-identifier"
              className="w-40"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
            />
          </Field>
          {blocks.length > 0 ? (
            <Field label="Bloco" htmlFor="unit-block">
              <Select
                id="unit-block"
                className="w-48"
                value={blockId}
                onChange={(event) => setBlockId(event.target.value)}
              >
                <option value="">Sem bloco</option>
                {blocks.map((block) => (
                  <option key={block.id} value={block.id}>
                    {block.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Button type="submit" loading={createUnit.isPending}>
            Criar unidade
          </Button>
        </div>
      </form>
    </Card>
  );
}

function ParkingRow({
  space,
  options,
  busy,
  onAssign,
}: {
  space: ParkingSpace;
  options: { id: string; label: string }[];
  busy: boolean;
  onAssign: (unitId: string | null) => void;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-2.5">
      <div>
        <p className="font-mono font-medium">{space.identifier}</p>
        <p className="text-sm text-muted-foreground">
          {space.unitIdentifier ? `Unidade ${space.unitIdentifier}` : 'Do condomínio'}
        </p>
      </div>
      <Select
        aria-label={`Unidade da vaga ${space.identifier}`}
        className="w-56"
        disabled={busy}
        value={space.unitId ?? ''}
        onChange={(event) => onAssign(event.target.value || null)}
      >
        <option value="">Do condomínio</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </Select>
    </li>
  );
}

function ParkingCard({
  condominiumId,
  options,
}: {
  condominiumId?: string;
  options: { id: string; label: string }[];
}) {
  const spaces = useParkingSpaces(condominiumId);
  const { create, assign } = useParkingActions(condominiumId);
  const [identifier, setIdentifier] = useState('');
  const [unitId, setUnitId] = useState('');
  const [failure, setFailure] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    const trimmed = identifier.trim();
    if (!trimmed || trimmed.length > 20) {
      setFailure('Use de 1 a 20 caracteres.');
      return;
    }
    try {
      await create.mutateAsync({ identifier: trimmed, unitId: unitId || undefined });
      setIdentifier('');
      setUnitId('');
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível criar a vaga.'));
    }
  };

  const assignFailure = assign.error ? errorMessage(assign.error) : undefined;
  return (
    <Card>
      <CardTitle className="mb-3">Vagas de garagem</CardTitle>
      {assignFailure ? <Alert tone="error">{assignFailure}</Alert> : null}
      {spaces.error ? (
        <RetryAlert message={errorMessage(spaces.error)} onRetry={() => void spaces.refetch()} />
      ) : null}
      {spaces.data && spaces.data.length > 0 ? (
        <ul aria-label="Vagas" className="mb-4 divide-y divide-border">
          {spaces.data.map((space) => (
            <ParkingRow
              key={space.id}
              space={space}
              options={options}
              busy={assign.isPending}
              onAssign={(target) => assign.mutate({ spaceId: space.id, unitId: target })}
            />
          ))}
        </ul>
      ) : (
        <ListStatus
          pending={spaces.isPending}
          failed={Boolean(spaces.error)}
          empty="Nenhuma vaga cadastrada."
        />
      )}
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3" noValidate>
        {failure ? <Alert tone="error">{failure}</Alert> : null}
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Identificação da vaga" htmlFor="parking-identifier">
            <Input
              id="parking-identifier"
              className="w-40"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
            />
          </Field>
          <Field label="Unidade da vaga" htmlFor="parking-unit">
            <Select
              id="parking-unit"
              className="w-56"
              value={unitId}
              onChange={(event) => setUnitId(event.target.value)}
            >
              <option value="">Do condomínio</option>
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" loading={create.isPending}>
            Criar vaga
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function StructurePage() {
  const { membership } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const blocks = useBlocks(condominiumId, true);
  const units = useUnitRows(condominiumId);
  const blockNames = new Map(blocks.data?.map((block) => [block.id, block.name]));
  const options = (units.data ?? []).map((unit) => ({
    id: unit.id,
    label: unitLabel(unit, blockNames),
  }));
  const failure = blocks.error ?? units.error;
  const retry = () => {
    void blocks.refetch();
    void units.refetch();
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold">Estrutura</h1>
        <p className="text-sm text-muted-foreground">
          Blocos, unidades e vagas de {membership?.condominiumName ?? 'este condomínio'}.
        </p>
      </div>
      {failure ? <RetryAlert message={errorMessage(failure)} onRetry={retry} /> : null}
      <BlocksCard condominiumId={condominiumId} blocks={blocks.data ?? []} />
      <UnitsCard
        condominiumId={condominiumId}
        blocks={blocks.data ?? []}
        units={units.data ?? []}
        blockNames={blockNames}
        loading={units.isPending}
      />
      <ParkingCard condominiumId={condominiumId} options={options} />
    </div>
  );
}
