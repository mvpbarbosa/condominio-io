'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { Alert } from '@/components/ui/surface';
import { ApiError, errorMessage, sessionRequest } from '@/lib/api/client';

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

type ResetValues = z.infer<typeof schema>;

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [failure, setFailure] = useState<string>();
  const [expired, setExpired] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({ resolver: zodResolver(schema) });

  const submit = handleSubmit(async ({ password }) => {
    setFailure(undefined);
    try {
      await sessionRequest('/api/session/password-reset/confirm', 'POST', { token, password });
      router.replace('/painel');
      router.refresh();
    } catch (error) {
      setExpired(error instanceof ApiError && error.code === 'PASSWORD_RESET_INVALID');
      setFailure(errorMessage(error, 'Não foi possível criar a senha agora.'));
    }
  });

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-4">
      {failure ? <Alert tone="error">{failure}</Alert> : null}
      {expired ? (
        <Link
          href="/esqueci-senha"
          className="text-center text-sm font-medium text-primary hover:underline"
        >
          Pedir um link novo
        </Link>
      ) : null}
      <Field
        label="Senha nova"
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
      <Field
        label="Repita a senha nova"
        htmlFor="confirmation"
        error={errors.confirmation?.message}
      >
        <Input
          id="confirmation"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.confirmation)}
          {...register('confirmation')}
        />
      </Field>
      <Button type="submit" loading={isSubmitting}>
        {isSubmitting ? 'Salvando...' : 'Criar senha e entrar'}
      </Button>
    </form>
  );
}
