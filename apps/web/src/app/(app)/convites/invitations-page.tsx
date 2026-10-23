'use client';

import { Copy } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form';
import { MaskedInput } from '@/components/ui/masked-input';
import { Alert, Badge, Card, CardTitle, ListStatus, RetryAlert } from '@/components/ui/surface';
import { invitationLink, roleLabel } from '@/lib/admin-labels';
import {
  type CreatedInvitation,
  useCreateInvitation,
  useInvitations,
  useRoles,
} from '@/lib/api/admin';
import { errorMessage } from '@/lib/api/client';
import { useBlocks } from '@/lib/api/community';
import { type RelationType, useResidentActions, useUnitRows } from '@/lib/api/people';
import { unitLabel } from '@/lib/api/units';
import { useCondominium } from '@/lib/condominium-context';
import { formatDateTime } from '@/lib/format';
import { isValidCpf, maskCpf, onlyDigits } from '@/lib/masks';
import { RELATION_TYPES } from '@/lib/people-labels';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Created {
  name: string;
  email: string;
  link: string;
  emailSent: boolean;
  linkFailure?: string;
}

function SharedLink({ created }: { created: Created }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(created.link);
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
          {created.emailSent
            ? `Convite criado para ${created.name} e enviado para ${created.email}. Se o email não chegar, envie o link abaixo: ele só aparece agora.`
            : `Convite criado para ${created.name}. Envie o link abaixo para a pessoa definir a senha: ele só aparece agora.`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label="Link do convite"
            readOnly
            value={created.link}
            className="min-w-0 flex-1 font-mono text-xs"
            onFocus={(event) => event.target.select()}
          />
          <Button variant="secondary" onClick={() => void copy()}>
            <Copy aria-hidden className="h-4 w-4" />
            {copied ? 'Copiado' : 'Copiar link'}
          </Button>
        </div>
        {created.linkFailure ? (
          <p className="text-destructive">
            A unidade não foi vinculada: {created.linkFailure} Depois do aceite, vincule em Membros.
          </p>
        ) : null}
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
  const linksUnits = can('resident.update');
  const invitations = useInvitations(condominiumId);
  const roles = useRoles(condominiumId, assignsRoles);
  const blocks = useBlocks(condominiumId, linksUnits);
  const units = useUnitRows(condominiumId, linksUnits);
  const invite = useCreateInvitation(condominiumId);
  const { link } = useResidentActions(condominiumId);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [cpf, setCpf] = useState('');
  const [roleId, setRoleId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [relationType, setRelationType] = useState<RelationType>('RESIDENT');
  const [errors, setErrors] = useState<{ fullName?: string; email?: string; cpf?: string }>({});
  const [failure, setFailure] = useState<string>();
  const [created, setCreated] = useState<Created>();

  const defaultRoleId = roles.data?.find((role) => role.name === 'morador')?.id ?? '';
  const chosenRoleId = roleId || defaultRoleId;
  const roleNames = new Map(roles.data?.map((role) => [role.id, roleLabel(role.name)]));
  const blockNames = new Map(blocks.data?.map((block) => [block.id, block.name]));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(undefined);
    const next = {
      fullName: fullName.trim().length < 2 ? 'Informe o nome completo.' : undefined,
      email: EMAIL.test(email.trim()) ? undefined : 'Informe um email válido.',
      cpf: cpf && !isValidCpf(cpf) ? 'CPF inválido. Confira os números.' : undefined,
    };
    setErrors(next);
    if (next.fullName || next.email || next.cpf) return;

    let invitation: CreatedInvitation;
    try {
      invitation = await invite.mutateAsync({
        fullName: fullName.trim(),
        email: email.trim(),
        ...(cpf ? { cpf: onlyDigits(cpf) } : {}),
        ...(assignsRoles && chosenRoleId ? { roleId: chosenRoleId } : {}),
      });
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível convidar.'));
      return;
    }

    // O convite já existe; se o vínculo falhar, o link continua valendo e o vínculo fica para depois.
    let linkFailure: string | undefined;
    if (linksUnits && unitId) {
      try {
        await link.mutateAsync({ personId: invitation.personId, unitId, relationType });
      } catch (error) {
        linkFailure = errorMessage(error);
      }
    }
    setCreated({
      name: fullName.trim(),
      email: email.trim(),
      emailSent: invitation.emailSent,
      link: invitationLink(window.location.origin, invitation.token),
      linkFailure,
    });
    setFullName('');
    setEmail('');
    setCpf('');
    setRoleId('');
    setUnitId('');
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Convites</h1>

      {created ? <SharedLink key={created.link} created={created} /> : null}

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
            <Field
              label="CPF"
              htmlFor="invite-cpf"
              error={errors.cpf}
              hint="Opcional. Com o CPF de quem já está em Moradores, o acesso fica ligado a esse cadastro."
            >
              <MaskedInput
                id="invite-cpf"
                inputMode="numeric"
                placeholder="000.000.000-00"
                mask={maskCpf}
                value={cpf}
                aria-invalid={Boolean(errors.cpf)}
                onValueChange={setCpf}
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
            {linksUnits ? (
              <>
                <Field label="Unidade" htmlFor="invite-unit" hint="Opcional.">
                  <Select
                    id="invite-unit"
                    value={unitId}
                    onChange={(event) => setUnitId(event.target.value)}
                  >
                    <option value="">Sem unidade por enquanto</option>
                    {(units.data ?? []).map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {unitLabel(unit, blockNames)}
                      </option>
                    ))}
                  </Select>
                </Field>
                {unitId ? (
                  <Field label="Relação com a unidade" htmlFor="invite-relation">
                    <Select
                      id="invite-relation"
                      value={relationType}
                      onChange={(event) => setRelationType(event.target.value as RelationType)}
                    >
                      {RELATION_TYPES.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ) : null}
              </>
            ) : null}
          </div>
          <Button type="submit" className="self-start" loading={invite.isPending || link.isPending}>
            {invite.isPending || link.isPending ? 'Convidando...' : 'Convidar'}
          </Button>
        </form>
      </Card>

      {invitations.error ? (
        <RetryAlert
          message={errorMessage(invitations.error)}
          onRetry={() => void invitations.refetch()}
        />
      ) : null}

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
          <ListStatus
            pending={invitations.isPending}
            failed={Boolean(invitations.error)}
            empty="Nenhum convite aguardando aceite."
          />
        )}
      </Card>
    </div>
  );
}
