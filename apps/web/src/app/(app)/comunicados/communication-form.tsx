'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/form';
import { Alert, Card, CardTitle } from '@/components/ui/surface';
import { errorMessage } from '@/lib/api/client';
import {
  type AudienceChoice,
  audiencesFrom,
  type CommunicationDetail,
  choiceFrom,
  type Named,
  useBlocks,
  useSaveCommunication,
} from '@/lib/api/community';
import { useUnitRows } from '@/lib/api/people';
import { unitLabel } from '@/lib/api/units';
import { useCondominium } from '@/lib/condominium-context';
import { focusFirstError } from '@/lib/focus-error';

function TargetList({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: Named[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  if (options.length === 0) {
    return <p className="text-sm text-muted-foreground">Nada cadastrado ainda.</p>;
  }
  return (
    <fieldset className="grid max-h-56 gap-1 overflow-y-auto rounded-lg border border-border p-3 sm:grid-cols-3">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label key={option.id} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={selected.includes(option.id)}
            onChange={() => onToggle(option.id)}
          />
          {option.name}
        </label>
      ))}
    </fieldset>
  );
}

export function CommunicationForm({ existing }: { existing?: CommunicationDetail }) {
  const router = useRouter();
  const { membership } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [choice, setChoice] = useState<AudienceChoice>(
    existing ? choiceFrom(existing.audiences) : { kind: 'condominium' },
  );
  const [failure, setFailure] = useState<string>();
  // Unidade aparece com o bloco: o mesmo número pode existir em blocos diferentes.
  const blocks = useBlocks(condominiumId, choice.kind !== 'condominium');
  const units = useUnitRows(condominiumId, choice.kind === 'units');
  const blockNames = new Map(blocks.data?.map((block) => [block.id, block.name]));
  const unitOptions = (units.data ?? []).map((unit): Named => ({
    id: unit.id,
    name: unitLabel(unit, blockNames),
  }));
  const save = useSaveCommunication(condominiumId);

  const toggle = (id: string) => {
    if (choice.kind === 'condominium') return;
    const ids = choice.ids.includes(id)
      ? choice.ids.filter((item) => item !== id)
      : [...choice.ids, id];
    setChoice({ ...choice, ids });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fail = (message: string) => {
      setFailure(message);
      focusFirstError(form);
    };
    setFailure(undefined);
    if (!title.trim() || !body.trim()) {
      fail('Informe o título e o texto do comunicado.');
      return;
    }
    const audiences = audiencesFrom(choice);
    if (audiences.length === 0) {
      fail('Escolha ao menos um destino.');
      return;
    }
    try {
      const saved = await save.mutateAsync({
        id: existing?.id,
        title: title.trim(),
        body: body.trim(),
        audiences,
      });
      router.push(`/comunicados/${saved.id}`);
    } catch (error) {
      fail(errorMessage(error, 'Não foi possível salvar.'));
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">
        {existing ? 'Editar comunicado' : 'Novo comunicado'}
      </h1>
      {failure ? <Alert tone="error">{failure}</Alert> : null}
      <Card className="flex flex-col gap-4">
        <Field label="Título" htmlFor="title">
          <Input
            id="title"
            maxLength={120}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field label="Texto" htmlFor="body">
          <Textarea
            id="body"
            rows={8}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
        </Field>
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle>Quem recebe</CardTitle>
        <div role="radiogroup" aria-label="Quem recebe" className="flex flex-wrap gap-4 text-sm">
          {(
            [
              ['condominium', 'Todo o condomínio'],
              ['blocks', 'Blocos'],
              ['units', 'Unidades'],
            ] as const
          ).map(([kind, label]) => (
            <label key={kind} className="flex items-center gap-2">
              <input
                type="radio"
                name="audience"
                checked={choice.kind === kind}
                onChange={() => setChoice(kind === 'condominium' ? { kind } : { kind, ids: [] })}
              />
              {label}
            </label>
          ))}
        </div>
        {choice.kind === 'blocks' ? (
          <TargetList
            label="Blocos"
            options={blocks.data ?? []}
            selected={choice.ids}
            onToggle={toggle}
          />
        ) : null}
        {choice.kind === 'units' ? (
          <TargetList
            label="Unidades"
            options={unitOptions}
            selected={choice.ids}
            onToggle={toggle}
          />
        ) : null}
      </Card>

      <div className="flex gap-3">
        <Button type="submit" loading={save.isPending}>
          {save.isPending ? 'Salvando...' : 'Salvar rascunho'}
        </Button>
        <Button variant="secondary" onClick={() => router.back()}>
          Voltar
        </Button>
      </div>
    </form>
  );
}
