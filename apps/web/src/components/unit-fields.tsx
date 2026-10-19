'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/form';
import type { RelationType } from '@/lib/api/people';
import { RELATION_TYPES } from '@/lib/people-labels';

export interface UnitOption {
  id: string;
  label: string;
}

export function UnitRelationFields({
  idPrefix,
  options,
  unitId,
  relationType,
  onUnit,
  onRelation,
}: {
  idPrefix: string;
  options: UnitOption[];
  unitId: string;
  relationType: RelationType;
  onUnit: (value: string) => void;
  onRelation: (value: RelationType) => void;
}) {
  return (
    <>
      <Field label="Unidade" htmlFor={`${idPrefix}-unit`}>
        <Select
          id={`${idPrefix}-unit`}
          value={unitId}
          onChange={(event) => onUnit(event.target.value)}
        >
          <option value="">Escolha a unidade</option>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Relação com a unidade" htmlFor={`${idPrefix}-relation`}>
        <Select
          id={`${idPrefix}-relation`}
          value={relationType}
          onChange={(event) => onRelation(event.target.value as RelationType)}
        >
          {RELATION_TYPES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </Select>
      </Field>
    </>
  );
}

export function UnitLinkForm({
  idPrefix,
  options,
  busy,
  onLink,
  onDone,
}: {
  idPrefix: string;
  options: UnitOption[];
  busy: boolean;
  onLink: (unitId: string, relationType: RelationType) => Promise<boolean>;
  onDone: () => void;
}) {
  const [unitId, setUnitId] = useState('');
  const [relationType, setRelationType] = useState<RelationType>('RESIDENT');

  return (
    <div className="mt-3 flex flex-wrap items-end gap-3 rounded-lg border border-border p-3">
      <UnitRelationFields
        idPrefix={idPrefix}
        options={options}
        unitId={unitId}
        relationType={relationType}
        onUnit={setUnitId}
        onRelation={setRelationType}
      />
      <Button
        size="sm"
        loading={busy}
        disabled={!unitId}
        onClick={() =>
          void onLink(unitId, relationType).then((linked) => {
            if (linked) onDone();
          })
        }
      >
        Vincular
      </Button>
      <Button size="sm" variant="secondary" onClick={onDone}>
        Cancelar
      </Button>
    </div>
  );
}
