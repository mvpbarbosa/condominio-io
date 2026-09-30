'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { Alert } from '@/components/ui/surface';
import { ApiError, sessionRequest } from '@/lib/api/client';

// Mesmos limites da API (10 a 128 caracteres), para o erro aparecer antes do envio.
const schema = z
  .object({
    password: z
      .string()
      .min(10, 'A senha precisa ter ao menos 10 caracteres.')
      .max(128, 'A senha pode ter até 128 caracteres.'),
    confirmation: z.string(),
  })
  .refine((values) => values.password === values.confirmation, {
    path: ['confirmation'],
    message: 'As senhas não conferem.',
  });

type AcceptValues = z.infer<typeof schema>;

export function AcceptInvitationForm({ token }: { token: string }) {
  const router = useRouter();
  const [failure, setFailure] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AcceptValues>({ resolver: zodResolver(schema) });

  const submit = handleSubmit(async ({ password }) => {
    setFailure(undefined);
    try {
      await sessionRequest('/api/session/invitation', 'POST', { token, password });
      router.replace('/painel');
      router.refresh();
    } catch (error) {
      setFailure(error instanceof ApiError ? error.message : 'Não foi possível aceitar o convite.');
    }
  });

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-4">
      {failure ? <Alert tone="error">{failure}</Alert> : null}
      <Field
        label="Crie sua senha"
        htmlFor="password"
        error={errors.password?.message}
        hint="Use ao menos 10 caracteres."
      >
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.password)}
          {...register('password')}
        />
      </Field>
      <Field label="Repita a senha" htmlFor="confirmation" error={errors.confirmation?.message}>
        <Input
          id="confirmation"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.confirmation)}
          {...register('confirmation')}
        />
      </Field>
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Ativando...' : 'Ativar acesso'}
      </Button>
    </form>
  );
}
