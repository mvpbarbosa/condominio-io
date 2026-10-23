'use client';

import { useState } from 'react';
import { type UnitOption, UnitLinkForm } from '@/components/unit-fields';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/form';
import { Alert, Badge, Card, ListStatus, RetryAlert } from '@/components/ui/surface';
import { roleLabel } from '@/lib/admin-labels';
import { type Member, type Role, useMemberActions, useMembers, useRoles } from '@/lib/api/admin';
import { errorMessage } from '@/lib/api/client';
import { useBlocks } from '@/lib/api/community';
import { type RelationType, useResidentActions, useUnitRows } from '@/lib/api/people';
import { unitLabel } from '@/lib/api/units';
import { useCondominium } from '@/lib/condominium-context';
import { firstName } from '@/lib/format';

function RolesEditor({
  member,
  roles,
  busy,
  onSave,
  onCancel,
}: {
  member: Member;
  roles: Role[];
  busy: boolean;
  onSave: (roleIds: string[]) => void;
  onCancel: () => void;
}) {
  const [selected, setSelected] = useState(() => member.roles.map((role) => role.id));
  const toggle = (roleId: string) =>
    setSelected((current) =>
      current.includes(roleId) ? current.filter((id) => id !== roleId) : [...current, roleId],
    );

  return (
    <div className="mt-3 flex flex-col gap-3 rounded-lg border border-border p-3">
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
        <legend className="mb-2 text-sm font-medium">Papéis de {member.fullName}</legend>
        {roles.map((role) => (
          <Checkbox
            key={role.id}
            label={roleLabel(role.name)}
            checked={selected.includes(role.id)}
            onChange={() => toggle(role.id)}
          />
        ))}
      </fieldset>
      {selected.length === 0 ? (
        <p className="text-sm text-muted-foreground">Escolha ao menos um papel.</p>
      ) : null}
      <div className="flex gap-2">
        <Button
          size="sm"
          loading={busy}
          disabled={selected.length === 0}
          onClick={() => onSave(selected)}
        >
          Salvar papéis
        </Button>
        <Button size="sm" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function MemberRow({
  member,
  isSelf,
  roles,
  busy,
  unitOptions,
  onSaveRoles,
  onStatus,
  onLinkUnit,
}: {
  member: Member;
  isSelf: boolean;
  roles: Role[];
  busy: boolean;
  // Só vem para quem gere moradores: vincular a pessoa do acesso a uma unidade.
  unitOptions?: UnitOption[];
  onSaveRoles: (roleIds: string[]) => Promise<boolean>;
  onStatus: (action: 'suspend' | 'reactivate') => void;
  onLinkUnit: (unitId: string, relationType: RelationType) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [linking, setLinking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const active = member.status === 'ACTIVE';

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {member.fullName}
            {isSelf ? <Badge>Você</Badge> : null}
          </p>
          <p className="truncate text-sm text-muted-foreground">{member.email}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {member.roles.map((role) => (
              <Badge key={role.id} tone="primary">
                {roleLabel(role.name)}
              </Badge>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={active ? 'success' : 'danger'}>{active ? 'Ativo' : 'Suspenso'}</Badge>
          {confirming ? (
            <>
              <span className="text-sm">Suspender o acesso de {firstName(member.fullName)}?</span>
              <Button
                size="sm"
                variant="destructive"
                loading={busy}
                onClick={() => {
                  onStatus('suspend');
                  setConfirming(false);
                }}
              >
                Sim
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setConfirming(false)}>
                Não
              </Button>
            </>
          ) : (
            <>
              {!editing ? (
                <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                  Alterar papéis
                </Button>
              ) : null}
              {unitOptions && !linking ? (
                <Button size="sm" variant="secondary" onClick={() => setLinking(true)}>
                  Vincular a unidade
                </Button>
              ) : null}
              {/* Suspender a si mesmo tiraria o acesso a esta tela no meio da ação. */}
              {active && !isSelf ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setConfirming(true)}
                >
                  Suspender
                </Button>
              ) : null}
              {!active ? (
                <Button size="sm" disabled={busy} onClick={() => onStatus('reactivate')}>
                  Reativar
                </Button>
              ) : null}
            </>
          )}
        </div>
      </div>
      {editing ? (
        <RolesEditor
          member={member}
          roles={roles}
          busy={busy}
          onCancel={() => setEditing(false)}
          onSave={(roleIds) =>
            void onSaveRoles(roleIds).then((saved) => {
              if (saved) setEditing(false);
            })
          }
        />
      ) : null}
      {unitOptions && linking ? (
        <UnitLinkForm
          idPrefix={`member-${member.membershipId}`}
          options={unitOptions}
          busy={busy}
          onLink={onLinkUnit}
          onDone={() => setLinking(false)}
        />
      ) : null}
    </li>
  );
}

export function MembersPage() {
  const { me, membership, can } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const linksUnits = can('resident.update');
  const members = useMembers(condominiumId);
  const roles = useRoles(condominiumId);
  const blocks = useBlocks(condominiumId, linksUnits);
  const units = useUnitRows(condominiumId, linksUnits);
  const { replaceRoles, setStatus } = useMemberActions(condominiumId);
  const { link } = useResidentActions(condominiumId);
  const [failure, setFailure] = useState<string>();
  const [linked, setLinked] = useState<string>();

  const blockNames = new Map(blocks.data?.map((block) => [block.id, block.name]));
  const unitOptions = linksUnits
    ? (units.data ?? []).map((unit) => ({ id: unit.id, label: unitLabel(unit, blockNames) }))
    : undefined;

  const report = (error: unknown) => setFailure(errorMessage(error, 'Não foi possível salvar.'));

  const linkUnit = async (
    member: Member,
    unitId: string,
    relationType: RelationType,
  ): Promise<boolean> => {
    setFailure(undefined);
    setLinked(undefined);
    try {
      await link.mutateAsync({ personId: member.personId, unitId, relationType });
      setLinked(`${member.fullName} foi vinculado(a) à unidade.`);
      return true;
    } catch (error) {
      report(error);
      return false;
    }
  };

  const saveRoles = async (membershipId: string, roleIds: string[]): Promise<boolean> => {
    setFailure(undefined);
    try {
      await replaceRoles.mutateAsync({ membershipId, roleIds });
      return true;
    } catch (error) {
      report(error);
      return false;
    }
  };

  const changeStatus = (membershipId: string, action: 'suspend' | 'reactivate') => {
    setFailure(undefined);
    setStatus.mutate({ membershipId, action }, { onError: report });
  };

  const page = members.data;
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold">Membros</h1>
        <p className="text-sm text-muted-foreground">
          Quem tem acesso a {membership?.condominiumName ?? 'este condomínio'} e com quais papéis.
        </p>
      </div>

      {failure ? <Alert tone="error">{failure}</Alert> : null}
      {linked ? <Alert tone="success">{linked}</Alert> : null}
      {members.error ? (
        <RetryAlert message={errorMessage(members.error)} onRetry={() => void members.refetch()} />
      ) : null}

      <Card>
        {page && page.data.length > 0 ? (
          <>
            <ul className="divide-y divide-border">
              {page.data.map((member) => (
                <MemberRow
                  key={member.membershipId}
                  member={member}
                  isSelf={member.userId === me.id}
                  roles={roles.data ?? []}
                  busy={replaceRoles.isPending || setStatus.isPending || link.isPending}
                  unitOptions={unitOptions}
                  onSaveRoles={(roleIds) => saveRoles(member.membershipId, roleIds)}
                  onStatus={(action) => changeStatus(member.membershipId, action)}
                  onLinkUnit={(unitId, relationType) => linkUnit(member, unitId, relationType)}
                />
              ))}
            </ul>
            {page.meta.total > page.data.length ? (
              <p className="pt-3 text-sm text-muted-foreground">
                Mostrando {page.data.length} de {page.meta.total} membros.
              </p>
            ) : null}
          </>
        ) : (
          <ListStatus
            pending={members.isPending}
            failed={Boolean(members.error)}
            empty="Nenhum membro."
          />
        )}
      </Card>
    </div>
  );
}
