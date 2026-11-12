'use client';

import { type FormEvent, useState } from 'react';
import { type CreatedInvite, InvitationNotice } from '@/components/invitation-notice';
import { type UnitOption, UnitLinkForm, UnitRelationFields } from '@/components/unit-fields';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { Checkbox, Field, Input, Select } from '@/components/ui/form';
import { MaskedInput } from '@/components/ui/masked-input';
import { Alert, Badge, Card, CardTitle, ListStatus, RetryAlert } from '@/components/ui/surface';
import { invitationLink } from '@/lib/admin-labels';
import { useCreateInvitation } from '@/lib/api/admin';
import { errorMessage } from '@/lib/api/client';
import { useBlocks } from '@/lib/api/community';
import {
  type RelationType,
  type Resident,
  useResidentActions,
  useResidents,
  useUnitRows,
} from '@/lib/api/people';
import { unitLabel } from '@/lib/api/units';
import { useCondominium } from '@/lib/condominium-context';
import { firstName, formatDateOnly } from '@/lib/format';
import { isValidCpf, isValidPhone, maskCpf, maskPhone, onlyDigits } from '@/lib/masks';
import { formatPhone, relationLabel } from '@/lib/people-labels';
import { showToast } from '@/lib/toast';

function ResidentRow({
  resident,
  options,
  canUpdate,
  busy,
  onUnlink,
  onLink,
}: {
  resident: Resident;
  options: UnitOption[];
  canUpdate: boolean;
  busy: boolean;
  onUnlink: () => void;
  onLink: (unitId: string, relationType: RelationType) => Promise<boolean>;
}) {
  const confirm = useConfirm();
  const [linking, setLinking] = useState(false);
  const unit = resident.blockName
    ? `${resident.blockName} · ${resident.unitIdentifier}`
    : resident.unitIdentifier;
  const open = !resident.endDate;

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{resident.fullName}</p>
          <p className="text-sm text-muted-foreground">
            {relationLabel(resident.relationType)} · Unidade {unit} · desde{' '}
            {formatDateOnly(resident.startDate)}
            {resident.phone ? ` · ${formatPhone(resident.phone)}` : ''}
            {resident.cpfLast4 ? ` · CPF final ${resident.cpfLast4}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {open ? null : <Badge>Encerrado em {formatDateOnly(resident.endDate as string)}</Badge>}
          {canUpdate && open ? (
            <>
              {!linking ? (
                <Button size="sm" variant="secondary" onClick={() => setLinking(true)}>
                  Vincular a outra unidade
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                loading={busy}
                onClick={() =>
                  void confirm({
                    title: 'Encerrar vínculo?',
                    description: `${firstName(resident.fullName)} deixa de estar ligado(a) à unidade ${unit}. O vínculo continua no histórico.`,
                    confirmLabel: 'Encerrar vínculo',
                  }).then((confirmed) => {
                    if (confirmed) onUnlink();
                  })
                }
              >
                Encerrar vínculo
              </Button>
            </>
          ) : null}
        </div>
      </div>
      {linking ? (
        <UnitLinkForm
          idPrefix={`link-${resident.personUnitId}`}
          options={options.filter((option) => option.id !== resident.unitId)}
          busy={busy}
          onLink={onLink}
          onDone={() => setLinking(false)}
        />
      ) : null}
    </li>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ResidentRegistration {
  fullName: string;
  unitId: string;
  relationType: RelationType;
  cpf?: string;
  phone?: string;
  // Com email, o convite sai junto, sem papel: quem é cadastrado aqui entra como morador.
  email?: string;
}

function RegisterResident({
  options,
  invites,
  onRegister,
  busy,
}: {
  options: UnitOption[];
  invites: boolean;
  onRegister: (input: ResidentRegistration) => Promise<boolean>;
  busy: boolean;
}) {
  const [fullName, setFullName] = useState('');
  const [unitId, setUnitId] = useState('');
  const [relationType, setRelationType] = useState<RelationType>('RESIDENT');
  const [cpf, setCpf] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [missing, setMissing] = useState<string>();
  const [errors, setErrors] = useState<{ cpf?: string; phone?: string; email?: string }>({});

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedEmail = email.trim();
    const next = {
      cpf:
        cpf && !isValidCpf(cpf)
          ? 'CPF inválido. Confira os números.'
          : trimmedEmail && !cpf
            ? 'Para enviar o convite de acesso, informe o CPF.'
            : undefined,
      phone:
        phone && !isValidPhone(phone)
          ? 'Informe o telefone com DDD, como (11) 91234-5678.'
          : undefined,
      email: trimmedEmail && !EMAIL.test(trimmedEmail) ? 'Informe um email válido.' : undefined,
    };
    setErrors(next);
    if (fullName.trim().length < 2 || !unitId) {
      setMissing('Informe o nome e a unidade.');
      return;
    }
    setMissing(undefined);
    if (next.cpf || next.phone || next.email) return;
    const registered = await onRegister({
      fullName: fullName.trim(),
      unitId,
      relationType,
      cpf: cpf ? onlyDigits(cpf) : undefined,
      phone: phone ? onlyDigits(phone) : undefined,
      email: invites && trimmedEmail ? trimmedEmail : undefined,
    });
    if (registered) {
      setFullName('');
      setCpf('');
      setPhone('');
      setEmail('');
    }
  };

  return (
    <Card>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4" noValidate>
        <div>
          <CardTitle>Cadastrar morador</CardTitle>
          <p className="text-sm text-muted-foreground">
            {invites
              ? 'Com o email, o convite de acesso ao app sai junto, como morador, ligado a este cadastro. Sem email, a pessoa fica só no cadastro.'
              : 'O cadastro não dá acesso ao app; quem convida é a administração, com o mesmo CPF.'}
          </p>
        </div>
        {missing ? <Alert tone="error">{missing}</Alert> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome completo" htmlFor="resident-name">
            <Input
              id="resident-name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
            />
          </Field>
          <UnitRelationFields
            idPrefix="resident"
            options={options}
            unitId={unitId}
            relationType={relationType}
            onUnit={setUnitId}
            onRelation={setRelationType}
          />
          <Field
            label="CPF"
            htmlFor="resident-cpf"
            hint={invites ? 'Obrigatório para enviar o convite.' : 'Opcional.'}
            error={errors.cpf}
          >
            <MaskedInput
              id="resident-cpf"
              inputMode="numeric"
              placeholder="000.000.000-00"
              mask={maskCpf}
              value={cpf}
              aria-invalid={Boolean(errors.cpf)}
              onValueChange={setCpf}
            />
          </Field>
          <Field label="Telefone" htmlFor="resident-phone" hint="Opcional." error={errors.phone}>
            <MaskedInput
              id="resident-phone"
              type="tel"
              inputMode="tel"
              placeholder="(00) 00000-0000"
              mask={maskPhone}
              value={phone}
              aria-invalid={Boolean(errors.phone)}
              onValueChange={setPhone}
            />
          </Field>
          {invites ? (
            <Field
              label="Email para acesso ao app"
              htmlFor="resident-email"
              hint="Opcional. Recebe o convite para criar a senha."
              error={errors.email}
            >
              <Input
                id="resident-email"
                type="email"
                value={email}
                aria-invalid={Boolean(errors.email)}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
          ) : null}
        </div>
        <Button type="submit" className="self-start" loading={busy}>
          {busy ? 'Cadastrando...' : 'Cadastrar'}
        </Button>
      </form>
    </Card>
  );
}

export function ResidentsPage() {
  const { membership, can } = useCondominium();
  const condominiumId = membership?.condominiumId;
  const [unitFilter, setUnitFilter] = useState('');
  const [includeEnded, setIncludeEnded] = useState(false);
  const blocks = useBlocks(condominiumId, true);
  const units = useUnitRows(condominiumId);
  const residents = useResidents(condominiumId, {
    unitId: unitFilter || undefined,
    includeEnded,
  });
  const { register, link, unlink } = useResidentActions(condominiumId);
  const invite = useCreateInvitation(condominiumId);
  const [failure, setFailure] = useState<string>();
  const [created, setCreated] = useState<CreatedInvite>();

  const blockNames = new Map(blocks.data?.map((block) => [block.id, block.name]));
  const options = (units.data ?? []).map((unit) => ({
    id: unit.id,
    label: unitLabel(unit, blockNames),
  }));

  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    setFailure(undefined);
    try {
      await action();
      return true;
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível salvar.'));
      return false;
    }
  };

  // O cadastro vale mesmo se o convite falhar: a pessoa fica em Moradores, e o convite pode ser
  // refeito em Convites com o mesmo CPF.
  const registerAndInvite = async ({ email, ...resident }: ResidentRegistration) => {
    setCreated(undefined);
    const registered = await run(() => register.mutateAsync(resident));
    if (!registered || !email || !resident.cpf) return registered;
    try {
      const invitation = await invite.mutateAsync({
        fullName: resident.fullName,
        email,
        cpf: resident.cpf,
      });
      setCreated({
        name: resident.fullName,
        email,
        emailSent: invitation.emailSent,
        link: invitationLink(window.location.origin, invitation.token),
      });
    } catch (error) {
      setFailure(
        `Morador cadastrado, mas o convite não saiu: ${errorMessage(error)} Refaça em Convites com o mesmo CPF.`,
      );
    }
    return true;
  };

  const page = residents.data;
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Moradores</h1>

      <div className="flex flex-wrap items-end gap-4">
        <Field label="Filtrar por unidade" htmlFor="residents-unit">
          <Select
            id="residents-unit"
            className="w-56"
            value={unitFilter}
            onChange={(event) => setUnitFilter(event.target.value)}
          >
            <option value="">Todas as unidades</option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        <Checkbox
          className="pb-2.5"
          label="Mostrar vínculos encerrados"
          checked={includeEnded}
          onChange={(event) => setIncludeEnded(event.target.checked)}
        />
      </div>

      {failure ? <Alert tone="error">{failure}</Alert> : null}
      {created ? <InvitationNotice key={created.link} created={created} /> : null}
      {residents.error ? (
        <RetryAlert
          message={errorMessage(residents.error)}
          onRetry={() => void residents.refetch()}
        />
      ) : null}

      <Card>
        {page && page.data.length > 0 ? (
          <>
            <ul className="divide-y divide-border">
              {page.data.map((resident) => (
                <ResidentRow
                  key={resident.personUnitId}
                  resident={resident}
                  options={options}
                  canUpdate={can('resident.update')}
                  busy={link.isPending || unlink.isPending}
                  onUnlink={() =>
                    void run(() =>
                      unlink.mutateAsync({ personId: resident.personId, unitId: resident.unitId }),
                    )
                  }
                  onLink={async (unitId, relationType) => {
                    const linked = await run(() =>
                      link.mutateAsync({ personId: resident.personId, unitId, relationType }),
                    );
                    if (linked)
                      showToast(`${firstName(resident.fullName)} foi vinculado(a) à unidade.`);
                    return linked;
                  }}
                />
              ))}
            </ul>
            {page.meta.total > page.data.length ? (
              <p className="pt-3 text-sm text-muted-foreground">
                Mostrando {page.data.length} de {page.meta.total}. Filtre por unidade para ver os
                demais.
              </p>
            ) : null}
          </>
        ) : (
          <ListStatus
            pending={residents.isPending}
            failed={Boolean(residents.error)}
            empty="Nenhum morador encontrado."
          />
        )}
      </Card>

      {can('resident.create') ? (
        <RegisterResident
          options={options}
          invites={can('identity.invite')}
          busy={register.isPending || invite.isPending}
          onRegister={registerAndInvite}
        />
      ) : null}
    </div>
  );
}
