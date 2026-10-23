import type { Metadata } from 'next';
import { AuthLayout } from '@/components/auth-layout';
import { ResetPasswordForm } from './reset-password-form';

// O token vai no caminho: sem referrer, ele não vaza para outro site que a página chamar.
export const metadata: Metadata = { title: 'Criar senha nova', referrer: 'no-referrer' };

export default async function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return (
    <AuthLayout title="Criar senha nova" subtitle="Escolha a senha que você vai usar para entrar.">
      <ResetPasswordForm token={token} />
    </AuthLayout>
  );
}
