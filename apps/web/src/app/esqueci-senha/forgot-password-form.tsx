'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { Alert } from '@/components/ui/surface';
import { errorMessage, sessionRequest } from '@/lib/api/client';

const schema = z.object({ email: z.email('Informe um email válido.') });

type ForgotValues = z.infer<typeof schema>;

export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({ resolver: zodResolver(schema) });

  const submit = handleSubmit(async ({ email }) => {
    setFailure(undefined);
    try {
      await sessionRequest('/api/session/password-reset', 'POST', { email });
      setSentTo(email);
    } catch (error) {
      setFailure(errorMessage(error, 'Não foi possível enviar agora.'));
    }
  });

  // A mensagem é a mesma exista a conta ou não: a tela não confirma quem tem acesso.
  if (sentTo) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success">
          Se {sentTo} tiver acesso ao Condomín.io, enviamos um link para criar uma senha nova. Ele
          vale por pouco tempo e funciona uma vez. Confira também a caixa de spam.
        </Alert>
        <Link
          href="/login"
          className="text-center text-sm font-medium text-primary hover:underline"
        >
          Voltar para o login
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-4">
      {failure ? <Alert tone="error">{failure}</Alert> : null}
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(errors.email)}
          {...register('email')}
        />
      </Field>
      <Button type="submit" loading={isSubmitting}>
        {isSubmitting ? 'Enviando...' : 'Enviar link'}
      </Button>
      <Link href="/login" className="text-center text-sm font-medium text-primary hover:underline">
        Voltar para o login
      </Link>
    </form>
  );
}
