import type { Metadata } from 'next';
import { AuthLayout } from '@/components/auth-layout';
import { ForgotPasswordForm } from './forgot-password-form';

export const metadata: Metadata = { title: 'Esqueci minha senha' };

export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      title="Esqueci minha senha"
      subtitle="Informe o email do seu acesso e enviamos um link para criar uma senha nova."
    >
      <ForgotPasswordForm />
    </AuthLayout>
  );
}
