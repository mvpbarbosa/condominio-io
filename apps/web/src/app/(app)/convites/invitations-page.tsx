'use client';

import { Copy } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form';
import { Alert, Badge, Card, CardTitle, EmptyState } from '@/components/ui/surface';
import { invitationLink, roleLabel } from '@/lib/admin-labels';
import { useCreateInvitation, useInvitations, useRoles } from '@/lib/api/admin';
import { errorMessage } from '@/lib/api/client';
import { useCondominium } from '@/lib/condominium-context';
import { formatDateTime } from '@/lib/format';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function SharedLink({ name, link }: { name: string; link: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // Sem acesso à área de transferência: o campo segue selecionável para copiar à mão.
      setCopied(false);
    }
  };

  return (
    <Alert tone="success">
      <div className="flex flex-col gap-3">
        <p>
          Convite criado para {name}. Envie o link abaixo para a pessoa definir a senha: ele só
          aparece agora.
        </p>
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label="Link do convite"
            readOnly
            value={link}
            className="min-w-0 flex-1 font-mono text-xs"
            onFocus={(event) => event.target.select()}
          />
          <Button variant="secondary" onClick={() => void copy()}>
            <Copy aria-hidden className="h-4 w-4" />
            {copied ? 'Copiado' : 'Copiar link'}
          </Button>
        </div>
      </div>
    </Alert>
  );
}

export function InvitationsPage() {
  const { membership, can } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const timeZone = membership?.timezone ?? 'America/Sao_Paulo';
  // Convidar já com papel é atribuir papel, que a API só aceita de quem tem role.manage.
  const assignsRoles = can('role.manage');
  const invitations = useInvitations(condominiumId);
  const roles = useRoles(condominiumId, assignsRoles);
  const invite = useCreateInvitation(condominiumId);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState('');
  const [errors, setErrors] = useState<{ fullName?: string; email?: string }>({});
  const [failure, setFailure] = useState<string>();
  const [created, setCreated] = useState<{ name: string; link: string }>();

  const defaultRoleId = roles.data?.find((role) => role.name === 'morador')?.id ?? '';
  const chosenRoleId = roleId || defaultRoleId;
  const roleNames = new Map(roles.data?.map((role) => [role.id, roleLabel(role.name)]));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    const next = {
      fullName: fullName.trim().length < 2 ? 'Informe o nome completo.' : undefined,
      email: EMAIL.test(email.trim()) ? undefined : 'Informe um email válido.',
    };
    setErrors(next);
    if (next.fullName || next.email) return;

    try {
      const invitation = await invite.mutateAsync({
        fullName: fullName.trim(),
        email: email.trim(),
        ...(assignsRoles && chosenRoleId ? { roleId: chosenRoleId } : {}),
      });
      setCreated({
        name: fullName.trim(),
        link: invitationLink(window.location.origin, invitation.token),
      });
      setFullName('');
      setEmail('');
      setRoleId('');
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível convidar.'));
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Convites</h1>

      {created ? <SharedLink name={created.name} link={created.link} /> : null}

      <Card>
        <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4" noValidate>
          <CardTitle>Convidar pessoa</CardTitle>
          {failure ? <Alert tone="error">{failure}</Alert> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome completo" htmlFor="invite-name" error={errors.fullName}>
              <Input
                id="invite-name"
                value={fullName}
                aria-invalid={Boolean(errors.fullName)}
                onChange={(event) => setFullName(event.target.value)}
              />
            </Field>
            <Field label="Email" htmlFor="invite-email" error={errors.email}>
              <Input
                id="invite-email"
                type="email"
                value={email}
                aria-invalid={Boolean(errors.email)}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
            {assignsRoles ? (
              <Field
                label="Papel"
                htmlFor="invite-role"
                hint="O que a pessoa poderá fazer no condomínio depois de aceitar."
              >
                <Select
                  id="invite-role"
                  value={chosenRoleId}
                  onChange={(event) => setRoleId(event.target.value)}
                >
                  {(roles.data ?? []).map((role) => (
                    <option key={role.id} value={role.id}>
                      {roleLabel(role.name)}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}
          </div>
          <Button type="submit" className="self-start" disabled={invite.isPending}>
            {invite.isPending ? 'Convidando...' : 'Convidar'}
          </Button>
        </form>
      </Card>

      {invitations.error ? <Alert tone="error">{errorMessage(invitations.error)}</Alert> : null}

      <Card>
        <CardTitle className="mb-3">Aguardando aceite</CardTitle>
        {invitations.data && invitations.data.length > 0 ? (
          <ul className="divide-y divide-border">
            {invitations.data.map((invitation) => (
              <li
                key={invitation.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{invitation.destination}</p>
                  <p className="text-sm text-muted-foreground">
                    Enviado em {formatDateTime(invitation.createdAt, timeZone)} · vence em{' '}
                    {formatDateTime(invitation.expiresAt, timeZone)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {invitation.roleId && roleNames.get(invitation.roleId) ? (
                    <Badge tone="primary">{roleNames.get(invitation.roleId)}</Badge>
                  ) : null}
                  <Badge tone="warning">Pendente</Badge>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState>
            {invitations.isPending
              ? 'Carregando...'
              : invitations.error
                ? 'Lista indisponível.'
                : 'Nenhum convite aguardando aceite.'}
          </EmptyState>
        )}
      </Card>
    </div>
  );
}
