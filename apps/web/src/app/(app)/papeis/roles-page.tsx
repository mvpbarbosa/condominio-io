'use client';

import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input } from '@/components/ui/form';
import { Alert, Badge, Card, CardTitle, ListStatus, RetryAlert } from '@/components/ui/surface';
import { PERMISSION_GROUPS, roleLabel } from '@/lib/admin-labels';
import { type Role, useRoleActions, useRoles } from '@/lib/api/admin';
import { errorMessage } from '@/lib/api/client';
import { useCondominium } from '@/lib/condominium-context';

function PermissionPicker({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string[];
  onChange?: (next: string[]) => void;
  disabled?: boolean;
}) {
  const toggle = (key: string) =>
    onChange?.(value.includes(key) ? value.filter((item) => item !== key) : [...value, key]);

  return (
    <div role="group" aria-label={label} className="grid gap-4 sm:grid-cols-2">
      {PERMISSION_GROUPS.map((group) => (
        <fieldset key={group.title} className="flex flex-col gap-1.5">
          <legend className="mb-1 text-sm font-semibold">{group.title}</legend>
          {group.permissions.map(([key, text]) => (
            <Checkbox
              key={key}
              label={text}
              checked={value.includes(key)}
              disabled={disabled}
              onChange={() => toggle(key)}
            />
          ))}
        </fieldset>
      ))}
    </div>
  );
}

function RoleCard({
  role,
  busy,
  onSave,
}: {
  role: Role;
  busy: boolean;
  onSave: (permissionKeys: string[]) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(role.permissionKeys);
  const name = roleLabel(role.name);

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>{name}</CardTitle>
          {role.isSystemDefault ? <Badge>Padrão do sistema</Badge> : null}
          <span className="text-sm text-muted-foreground">
            {role.permissionKeys.length} permissão(ões)
          </span>
        </div>
        <div className="flex gap-2">
          {!editing ? (
            <Button size="sm" variant="secondary" onClick={() => setOpen((value) => !value)}>
              {open ? 'Ocultar permissões' : 'Ver permissões'}
            </Button>
          ) : null}
          {!role.isSystemDefault && !editing ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setDraft(role.permissionKeys);
                setEditing(true);
                setOpen(true);
              }}
            >
              Editar {name}
            </Button>
          ) : null}
        </div>
      </div>

      {open ? (
        <div className="mt-4 flex flex-col gap-4">
          <PermissionPicker
            label={`Permissões de ${name}`}
            value={editing ? draft : role.permissionKeys}
            onChange={setDraft}
            disabled={!editing}
          />
          {editing ? (
            <div className="flex gap-2">
              <Button
                size="sm"
                loading={busy}
                disabled={draft.length === 0}
                onClick={() =>
                  void onSave(draft).then((saved) => {
                    if (saved) setEditing(false);
                  })
                }
              >
                Salvar permissões
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setEditing(false)}>
                Cancelar
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

export function RolesPage() {
  const { membership } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const roles = useRoles(condominiumId);
  const { create, replacePermissions } = useRoleActions(condominiumId);
  const [name, setName] = useState('');
  const [permissionKeys, setPermissionKeys] = useState<string[]>([]);
  const [nameError, setNameError] = useState<string>();
  const [failure, setFailure] = useState<string>();

  const report = (error: unknown) => setFailure(errorMessage(error, 'Não foi possível salvar.'));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    const trimmed = name.trim().replace(/\s+/g, ' ');
    const invalidName = trimmed.length < 2 || trimmed.length > 60;
    setNameError(invalidName ? 'Use de 2 a 60 caracteres.' : undefined);
    if (invalidName || permissionKeys.length === 0) return;
    try {
      await create.mutateAsync({ name: trimmed, permissionKeys });
      setName('');
      setPermissionKeys([]);
    } catch (error) {
      report(error);
    }
  };

  const save = async (roleId: string, keys: string[]): Promise<boolean> => {
    setFailure(undefined);
    try {
      await replacePermissions.mutateAsync({ roleId, permissionKeys: keys });
      return true;
    } catch (error) {
      report(error);
      return false;
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold">Papéis</h1>
        <p className="text-sm text-muted-foreground">
          Cada papel reúne permissões. Os padrões do sistema não mudam; crie um papel para combinar
          permissões de outro jeito e atribua em Membros ou no convite.
        </p>
      </div>

      {failure ? <Alert tone="error">{failure}</Alert> : null}
      {roles.error ? (
        <RetryAlert message={errorMessage(roles.error)} onRetry={() => void roles.refetch()} />
      ) : null}

      {roles.data && roles.data.length > 0 ? (
        roles.data.map((role) => (
          <RoleCard
            key={role.id}
            role={role}
            busy={replacePermissions.isPending}
            onSave={(keys) => save(role.id, keys)}
          />
        ))
      ) : (
        <Card>
          <ListStatus
            pending={roles.isPending}
            failed={Boolean(roles.error)}
            empty="Nenhum papel."
          />
        </Card>
      )}

      <Card>
        <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4" noValidate>
          <CardTitle>Novo papel</CardTitle>
          <Field label="Nome do papel" htmlFor="role-name" error={nameError}>
            <Input
              id="role-name"
              className="max-w-sm"
              value={name}
              aria-invalid={Boolean(nameError)}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <PermissionPicker
            label="Permissões do novo papel"
            value={permissionKeys}
            onChange={setPermissionKeys}
          />
          {permissionKeys.length === 0 ? (
            <p className="text-sm text-muted-foreground">Marque ao menos uma permissão.</p>
          ) : null}
          <Button
            type="submit"
            className="self-start"
            loading={create.isPending}
            disabled={permissionKeys.length === 0}
          >
            {create.isPending ? 'Criando...' : 'Criar papel'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
