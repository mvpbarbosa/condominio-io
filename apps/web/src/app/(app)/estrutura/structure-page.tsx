'use client';

import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { Checkbox, Field, Input, Select } from '@/components/ui/form';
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
import { cn } from '@/lib/utils';
import {
  batchError,
  floorPatternError,
  floorRows,
  sequenceIdentifiers,
  sequencePatternError,
} from '@/lib/structure';

function BlocksCard({
  condominiumId,
  blocks,
  unitsWithoutBlock,
}: {
  condominiumId?: string;
  blocks: Named[];
  unitsWithoutBlock: number;
}) {
  const { createBlock } = useStructureActions(condominiumId);
  const confirm = useConfirm();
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
    // O primeiro bloco recebe as unidades que estavam sem bloco: a pessoa precisa saber antes.
    if (blocks.length === 0 && unitsWithoutBlock > 0) {
      const confirmed = await confirm({
        title: `Criar o bloco ${trimmed}?`,
        description: `As ${unitsWithoutBlock} unidades que já existem passam para este bloco, porque condomínio com blocos não tem unidade sem bloco. Depois dá para mudar cada uma de bloco.`,
        confirmLabel: 'Criar bloco',
        tone: 'primary',
      });
      if (!confirmed) return;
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
          Nenhum bloco. Condomínio sem blocos cria as unidades direto; a partir do primeiro bloco,
          toda unidade fica em um.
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

const REASONS: Record<string, string> = {
  RESIDENTS: 'moradores',
  RESERVATIONS: 'reservas',
  VEHICLES: 'veículos',
  PARKING_SPACES: 'vaga ligada',
  COMMUNICATIONS: 'comunicados',
};

function UnitGrid({
  title,
  units,
  selection,
}: {
  title: string;
  units: UnitRow[];
  // Ligada no modo de excluir: a unidade vira um botão que entra e sai da seleção.
  selection?: { selected: Set<string>; toggle: (ids: string[], on: boolean) => void };
}) {
  const allSelected = units.length > 0 && units.every((unit) => selection?.selected.has(unit.id));
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-sm font-semibold">
          {title} <span className="font-normal text-muted-foreground">({units.length})</span>
        </h3>
        {selection ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              selection.toggle(
                units.map((unit) => unit.id),
                !allSelected,
              )
            }
          >
            {allSelected ? `Desmarcar ${title}` : `Marcar todas de ${title}`}
          </Button>
        ) : null}
      </div>
      <ul
        aria-label={`Unidades de ${title}`}
        className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1.5"
      >
        {units.map((unit) => {
          const inactive = unit.status !== 'ACTIVE';
          const chip = cn(
            'rounded-md border px-2 py-1 text-center font-mono text-sm',
            inactive
              ? 'border-destructive/30 bg-destructive/10 text-destructive'
              : 'border-border bg-muted/40',
          );
          if (!selection) {
            return (
              <li key={unit.id} className={chip}>
                {unit.identifier}
              </li>
            );
          }
          const selected = selection.selected.has(unit.id);
          return (
            <li key={unit.id}>
              <button
                type="button"
                aria-pressed={selected}
                aria-label={`${unit.identifier} de ${title}`}
                onClick={() => selection.toggle([unit.id], !selected)}
                className={cn(
                  chip,
                  'w-full',
                  selected
                    ? 'border-destructive bg-destructive text-destructive-foreground'
                    : 'hover:bg-muted',
                )}
              >
                {unit.identifier}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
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
  const { createUnit, moveUnit, deleteUnits } = useStructureActions(condominiumId);
  const confirm = useConfirm();
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deletion, setDeletion] = useState<{ deleted: number; kept: string[] }>();
  const [deleteFailure, setDeleteFailure] = useState<string>();
  const toggle = (ids: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  const selection = selecting ? { selected, toggle } : undefined;
  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
  };

  const removeSelected = async () => {
    const count = selected.size;
    const confirmed = await confirm({
      title: count === 1 ? 'Excluir 1 unidade?' : `Excluir ${count} unidades?`,
      description:
        'Só sai a unidade que nunca teve morador, reserva, veículo, vaga ou comunicado; as outras ficam, e a tela diz por quê. A exclusão não pode ser desfeita.',
      confirmLabel: 'Excluir',
    });
    if (!confirmed) return;
    setDeleteFailure(undefined);
    setDeletion(undefined);
    try {
      const result = await deleteUnits.mutateAsync([...selected]);
      setDeletion({
        deleted: result.deleted.length,
        kept: result.kept.map(
          (unit) =>
            `${unitLabel(unit, blockNames)} (${unit.reasons.map((reason) => REASONS[reason] ?? reason).join(', ')})`,
        ),
      });
      stopSelecting();
    } catch (error) {
      setDeleteFailure(errorMessage(error, 'Não foi possível excluir as unidades.'));
    }
  };
  const [filter, setFilter] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [blockId, setBlockId] = useState('');
  const [failure, setFailure] = useState<string>();
  const [moving, setMoving] = useState({ unitId: '', blockId: '' });
  const [moveFailure, setMoveFailure] = useState<string>();
  const hasBlocks = blocks.length > 0;
  const withoutBlock = units.filter((unit) => !unit.blockId);
  const groups = [
    ...blocks
      .filter((block) => !filter || block.id === filter)
      .map((block) => ({
        key: block.id,
        title: block.name,
        units: units.filter((unit) => unit.blockId === block.id),
      })),
    ...(!filter && withoutBlock.length > 0
      ? [{ key: 'none', title: 'Sem bloco', units: withoutBlock }]
      : []),
  ].filter((group) => group.units.length > 0);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    const trimmed = identifier.trim();
    if (!trimmed || trimmed.length > 20) {
      setFailure('Use de 1 a 20 caracteres.');
      return;
    }
    if (hasBlocks && !blockId) {
      setFailure('Escolha o bloco da unidade.');
      return;
    }
    try {
      await createUnit.mutateAsync({ identifier: trimmed, blockId: blockId || undefined });
      setIdentifier('');
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível criar a unidade.'));
    }
  };

  const move = async (event: FormEvent) => {
    event.preventDefault();
    setMoveFailure(undefined);
    if (!moving.unitId || !moving.blockId) {
      setMoveFailure('Escolha a unidade e o bloco novo.');
      return;
    }
    try {
      await moveUnit.mutateAsync(moving);
      setMoving({ unitId: '', blockId: '' });
    } catch (error) {
      setMoveFailure(errorMessage(error, 'Não foi possível mudar a unidade de bloco.'));
    }
  };

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle>Unidades</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          {hasBlocks ? (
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
          {units.length > 0 && !selecting ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setDeletion(undefined);
                setSelecting(true);
              }}
            >
              Excluir unidades
            </Button>
          ) : null}
        </div>
      </div>

      {selecting ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3">
          <p className="text-sm">
            {selected.size === 0
              ? 'Toque nas unidades criadas por engano para marcar.'
              : `${selected.size} unidade(s) marcada(s).`}
          </p>
          <div className="ml-auto flex gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={selected.size === 0}
              loading={deleteUnits.isPending}
              onClick={() => void removeSelected()}
            >
              Excluir marcadas
            </Button>
            <Button size="sm" variant="secondary" onClick={stopSelecting}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
      {deleteFailure ? <Alert tone="error">{deleteFailure}</Alert> : null}
      {deletion ? (
        <Alert tone={deletion.kept.length > 0 ? 'info' : 'success'}>
          {deletion.deleted === 1
            ? '1 unidade excluída.'
            : `${deletion.deleted} unidades excluídas.`}
          {deletion.kept.length > 0
            ? ` Ficaram, porque já têm histórico: ${deletion.kept.join('; ')}.`
            : ''}
        </Alert>
      ) : null}

      {hasBlocks && withoutBlock.length > 0 ? (
        <Alert>
          {withoutBlock.length === 1
            ? 'Uma unidade está sem bloco.'
            : `${withoutBlock.length} unidades estão sem bloco.`}{' '}
          Em condomínio com blocos, toda unidade fica em um: use &quot;Mudar de bloco&quot; abaixo.
        </Alert>
      ) : null}

      {groups.length > 0 ? (
        hasBlocks ? (
          <div className="flex flex-col gap-4">
            {groups.map((group) => (
              <UnitGrid
                key={group.key}
                title={group.title}
                units={group.units}
                selection={selection}
              />
            ))}
          </div>
        ) : (
          <UnitGrid title="Todas" units={units} selection={selection} />
        )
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
          {hasBlocks ? (
            <Field label="Bloco" htmlFor="unit-block">
              <Select
                id="unit-block"
                className="w-48"
                value={blockId}
                onChange={(event) => setBlockId(event.target.value)}
              >
                <option value="">Escolha o bloco</option>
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

      {hasBlocks && units.length > 0 ? (
        <form
          onSubmit={(event) => void move(event)}
          aria-label="Mudar de bloco"
          className="flex flex-col gap-3 border-t border-border pt-4"
          noValidate
        >
          <p className="text-sm font-medium">Mudar de bloco</p>
          {moveFailure ? <Alert tone="error">{moveFailure}</Alert> : null}
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Unidade a mudar" htmlFor="move-unit">
              <Select
                id="move-unit"
                className="w-56"
                value={moving.unitId}
                onChange={(event) => setMoving({ ...moving, unitId: event.target.value })}
              >
                <option value="">Escolha a unidade</option>
                {[...withoutBlock, ...units.filter((unit) => unit.blockId)].map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.blockId ? unitLabel(unit, blockNames) : `${unit.identifier} (sem bloco)`}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Bloco novo" htmlFor="move-block">
              <Select
                id="move-block"
                className="w-48"
                value={moving.blockId}
                onChange={(event) => setMoving({ ...moving, blockId: event.target.value })}
              >
                <option value="">Escolha o bloco</option>
                {blocks.map((block) => (
                  <option key={block.id} value={block.id}>
                    {block.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Button type="submit" variant="secondary" loading={moveUnit.isPending}>
              Mudar de bloco
            </Button>
          </div>
        </form>
      ) : null}
    </Card>
  );
}

type GeneratorMode = 'floors' | 'sequence' | 'copy';

const MODES: { value: GeneratorMode; label: string }[] = [
  { value: 'floors', label: 'Por andar' },
  { value: 'sequence', label: 'Numeração simples' },
  { value: 'copy', label: 'Copiar de um bloco' },
];

function toNumber(value: string): number {
  return value.trim() === '' ? Number.NaN : Number(value);
}

function GeneratorCard({
  condominiumId,
  blocks,
  units,
}: {
  condominiumId?: string;
  blocks: Named[];
  units: UnitRow[];
}) {
  const { createUnits } = useStructureActions(condominiumId);
  const hasBlocks = blocks.length > 0;
  const [mode, setMode] = useState<GeneratorMode>('floors');
  const [floors, setFloors] = useState({ firstFloor: '1', lastFloor: '4', perFloor: '4' });
  const [sequence, setSequence] = useState({ from: '1', to: '10', prefix: '' });
  const [source, setSource] = useState('');
  const [targets, setTargets] = useState<string[]>([]);
  const [failure, setFailure] = useState<string>();
  const [result, setResult] = useState<string>();

  const floorPattern = {
    firstFloor: toNumber(floors.firstFloor),
    lastFloor: toNumber(floors.lastFloor),
    perFloor: toNumber(floors.perFloor),
  };
  const sequencePattern = {
    from: toNumber(sequence.from),
    to: toNumber(sequence.to),
    prefix: sequence.prefix,
  };
  const patternError =
    mode === 'floors'
      ? floorPatternError(floorPattern)
      : mode === 'sequence'
        ? sequencePatternError(sequencePattern)
        : source
          ? undefined
          : 'Escolha o bloco que serve de modelo.';
  const rows = patternError
    ? []
    : mode === 'floors'
      ? floorRows(floorPattern)
      : mode === 'sequence'
        ? [sequenceIdentifiers(sequencePattern)]
        : [units.filter((unit) => unit.blockId === source).map((unit) => unit.identifier)];
  const identifiers = rows.flat();
  const chosenTargets = targets.filter((id) => mode !== 'copy' || id !== source);
  const tooMany = patternError ? undefined : batchError(identifiers.length, chosenTargets.length);

  const toggleTarget = (id: string, checked: boolean) =>
    setTargets(checked ? [...targets, id] : targets.filter((item) => item !== id));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    setResult(undefined);
    if (patternError ?? tooMany) {
      setFailure(patternError ?? tooMany);
      return;
    }
    if (hasBlocks && chosenTargets.length === 0) {
      setFailure('Escolha em quais blocos criar as unidades.');
      return;
    }
    try {
      const created = await createUnits.mutateAsync({ identifiers, blockIds: chosenTargets });
      const skipped = created.skipped.length;
      setResult(
        `${created.created.length} unidade(s) criada(s)${skipped > 0 ? `; ${skipped} já existia(m) e ficaram como estavam` : ''}.`,
      );
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível criar as unidades.'));
    }
  };

  return (
    <Card>
      <CardTitle className="mb-1">Gerar unidades</CardTitle>
      <p className="mb-4 text-sm text-muted-foreground">
        Monte a grade de uma vez e repita o mesmo padrão em vários blocos. O que já existe no bloco
        fica como está.
      </p>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4" noValidate>
        <div role="group" aria-label="Como gerar" className="flex flex-wrap gap-2">
          {MODES.filter((item) => item.value !== 'copy' || hasBlocks).map((item) => (
            <Button
              key={item.value}
              size="sm"
              variant={mode === item.value ? 'primary' : 'secondary'}
              aria-pressed={mode === item.value}
              onClick={() => setMode(item.value)}
            >
              {item.label}
            </Button>
          ))}
        </div>

        {mode === 'floors' ? (
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Primeiro andar" htmlFor="gen-first-floor">
              <Input
                id="gen-first-floor"
                inputMode="numeric"
                className="w-28"
                value={floors.firstFloor}
                onChange={(event) => setFloors({ ...floors, firstFloor: event.target.value })}
              />
            </Field>
            <Field label="Último andar" htmlFor="gen-last-floor">
              <Input
                id="gen-last-floor"
                inputMode="numeric"
                className="w-28"
                value={floors.lastFloor}
                onChange={(event) => setFloors({ ...floors, lastFloor: event.target.value })}
              />
            </Field>
            <Field label="Unidades por andar" htmlFor="gen-per-floor">
              <Input
                id="gen-per-floor"
                inputMode="numeric"
                className="w-28"
                value={floors.perFloor}
                onChange={(event) => setFloors({ ...floors, perFloor: event.target.value })}
              />
            </Field>
          </div>
        ) : mode === 'sequence' ? (
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Prefixo" htmlFor="gen-prefix" hint="Opcional, como Casa ou Loja">
              <Input
                id="gen-prefix"
                className="w-36"
                value={sequence.prefix}
                onChange={(event) => setSequence({ ...sequence, prefix: event.target.value })}
              />
            </Field>
            <Field label="De" htmlFor="gen-from">
              <Input
                id="gen-from"
                inputMode="numeric"
                className="w-24"
                value={sequence.from}
                onChange={(event) => setSequence({ ...sequence, from: event.target.value })}
              />
            </Field>
            <Field label="Até" htmlFor="gen-to">
              <Input
                id="gen-to"
                inputMode="numeric"
                className="w-24"
                value={sequence.to}
                onChange={(event) => setSequence({ ...sequence, to: event.target.value })}
              />
            </Field>
          </div>
        ) : (
          <Field label="Bloco modelo" htmlFor="gen-source">
            <Select
              id="gen-source"
              className="w-56"
              value={source}
              onChange={(event) => setSource(event.target.value)}
            >
              <option value="">Escolha o bloco</option>
              {blocks.map((block) => (
                <option key={block.id} value={block.id}>
                  {block.name}
                </option>
              ))}
            </Select>
          </Field>
        )}

        {hasBlocks ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">Criar nos blocos</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {blocks
                .filter((block) => mode !== 'copy' || block.id !== source)
                .map((block) => (
                  <Checkbox
                    key={block.id}
                    label={block.name}
                    checked={targets.includes(block.id)}
                    onChange={(event) => toggleTarget(block.id, event.target.checked)}
                  />
                ))}
            </div>
          </fieldset>
        ) : null}

        {patternError ? (
          <p className="text-sm text-muted-foreground">{patternError}</p>
        ) : identifiers.length > 0 ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">
              {identifiers.length} unidade(s)
              {chosenTargets.length > 1 ? ` em cada um dos ${chosenTargets.length} blocos` : ''}.
            </p>
            <div className="max-h-72 overflow-auto rounded-lg border border-border p-2">
              <table aria-label="Prévia das unidades" className="border-separate border-spacing-1">
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={index}>
                      {row.map((item) => (
                        <td
                          key={item}
                          className="rounded-md bg-muted/60 px-2 py-1 text-center font-mono text-sm"
                        >
                          {item}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">O bloco modelo ainda não tem unidades.</p>
        )}

        {failure ? <Alert tone="error">{failure}</Alert> : null}
        {result ? <Alert tone="success">{result}</Alert> : null}
        <div>
          <Button type="submit" loading={createUnits.isPending}>
            Gerar unidades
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
      <BlocksCard
        condominiumId={condominiumId}
        blocks={blocks.data ?? []}
        unitsWithoutBlock={(units.data ?? []).filter((unit) => !unit.blockId).length}
      />
      <UnitsCard
        condominiumId={condominiumId}
        blocks={blocks.data ?? []}
        units={units.data ?? []}
        blockNames={blockNames}
        loading={units.isPending}
      />
      <GeneratorCard
        condominiumId={condominiumId}
        blocks={blocks.data ?? []}
        units={units.data ?? []}
      />
      <ParkingCard condominiumId={condominiumId} options={options} />
    </div>
  );
}
