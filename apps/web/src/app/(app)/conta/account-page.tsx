'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { Alert, Badge, Card, CardTitle, EmptyState } from '@/components/ui/surface';
import { roleLabel } from '@/lib/admin-labels';
import { type ChangeResult, useChangePassword } from '@/lib/api/account';
import { ApiError } from '@/lib/api/client';
import { useCondominium } from '@/lib/condominium-context';
import { formatPhone } from '@/lib/people-labels';

// Mesmos limites da API (10 a 128 caracteres), para o erro aparecer antes do envio.
const schema = z
  .object({
    current: z.string().min(1, 'Informe a senha atual.'),
    next: z
      .string()
      .min(10, 'A senha nova precisa ter ao menos 10 caracteres.')
      .max(128, 'A senha nova pode ter até 128 caracteres.'),
    confirmation: z.string(),
  })
  .refine((values) => values.next === values.confirmation, {
    path: ['confirmation'],
    message: 'As senhas não conferem.',
  });

type PasswordValues = z.infer<typeof schema>;

function ChangePasswordForm({ email }: { email: string }) {
  const change = useChangePassword(email);
  const [failure, setFailure] = useState<string>();
  const [result, setResult] = useState<ChangeResult>();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PasswordValues>({ resolver: zodResolver(schema) });

  const submit = handleSubmit(async ({ current, next }) => {
    setFailure(undefined);
    setResult(undefined);
    try {
      setResult(await change.mutateAsync({ currentPassword: current, newPassword: next }));
      reset();
    } catch (error) {
      setFailure(
        error instanceof ApiError && error.code === 'VALIDATION_ERROR'
          ? 'A senha nova precisa ter de 10 a 128 caracteres.'
          : error instanceof ApiError
            ? error.message
            : 'Não foi possível trocar a senha.',
      );
    }
  });

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-4">
      <div>
        <CardTitle>Trocar senha</CardTitle>
        <p className="text-sm text-muted-foreground">
          As outras sessões abertas, em outros aparelhos, são encerradas.
        </p>
      </div>
      {failure ? <Alert tone="error">{failure}</Alert> : null}
      {result === 'signed-in' ? (
        <Alert tone="success">Senha trocada. As outras sessões foram encerradas.</Alert>
      ) : null}
      {result === 'signed-out' ? (
        <Alert tone="success">
          Senha trocada. <Link href="/login">Entre de novo</Link> com a senha nova.
        </Alert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Senha atual" htmlFor="current-password" error={errors.current?.message}>
          <Input
            id="current-password"
            type="password"
            autoComplete="current-password"
            aria-invalid={Boolean(errors.current)}
            {...register('current')}
          />
        </Field>
        <Field
          label="Senha nova"
          htmlFor="new-password"
          error={errors.next?.message}
          hint="Use ao menos 10 caracteres."
        >
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.next)}
            {...register('next')}
          />
        </Field>
        <Field
          label="Repita a senha nova"
          htmlFor="confirm-password"
          error={errors.confirmation?.message}
        >
          <Input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.confirmation)}
            {...register('confirmation')}
          />
        </Field>
      </div>
      <Button type="submit" className="self-start" disabled={isSubmitting}>
        {isSubmitting ? 'Trocando...' : 'Trocar senha'}
      </Button>
    </form>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

export function AccountPage() {
  const { me, memberships } = useCondominium();
  const platform = me.platformPermissions.length > 0;

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Minha conta</h1>

      <Card>
        <CardTitle className="mb-3">Meus dados</CardTitle>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <Detail label="Nome" value={me.person.fullName} />
          <Detail label="Email" value={me.email} />
          <Detail
            label="Telefone"
            value={me.person.phone ? formatPhone(me.person.phone) : 'Não informado'}
          />
          <Detail
            label="CPF"
            value={me.person.cpfLast4 ? `Final ${me.person.cpfLast4}` : 'Não informado'}
          />
        </dl>
        {memberships.length > 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Para mudar nome ou telefone, peça em{' '}
            <Link href="/pedidos" className="font-medium text-primary hover:underline">
              Pedidos
            </Link>
            : a administração do condomínio analisa a alteração.
          </p>
        ) : null}
      </Card>

      <Card>
        <CardTitle className="mb-3">Meus acessos</CardTitle>
        {platform || memberships.length > 0 ? (
          <ul className="divide-y divide-border">
            {platform ? (
              <li className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <p className="font-medium">Plataforma Condomín.io</p>
                <Badge tone="primary">Administração da plataforma</Badge>
              </li>
            ) : null}
            {memberships.map((membership) => (
              <li
                key={membership.condominiumId}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <p className="font-medium">{membership.condominiumName}</p>
                <div className="flex flex-wrap gap-1.5">
                  {membership.roles.map((role) => (
                    <Badge key={role.id} tone="primary">
                      {roleLabel(role.name)}
                    </Badge>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState>Nenhum acesso ativo.</EmptyState>
        )}
      </Card>

      <Card>
        <ChangePasswordForm email={me.email} />
      </Card>
    </div>
  );
}
