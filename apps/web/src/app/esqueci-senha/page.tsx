import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthLayout } from '@/components/auth-layout';
import { Alert } from '@/components/ui/surface';
import { apiBaseUrl } from '@/lib/session/config';
import { ForgotPasswordForm } from './forgot-password-form';

export const metadata: Metadata = { title: 'Esqueci minha senha' };

// Sem email configurado, o link nunca chegaria: a tela diz isso em vez de prometer um envio. Se a
// API não responder, o formulário aparece, e o erro fica para o envio.
async function recoveryAvailable(): Promise<boolean> {
  try {
    const response = await fetch(`${apiBaseUrl()}/auth/password-reset`, { cache: 'no-store' });
    if (!response.ok) return true;
    return ((await response.json()) as { available?: boolean }).available !== false;
  } catch {
    return true;
  }
}

export default async function ForgotPasswordPage() {
  const available = await recoveryAvailable();
  return (
    <AuthLayout
      title="Esqueci minha senha"
      subtitle="Informe o email do seu acesso e enviamos um link para criar uma senha nova."
    >
      {available ? (
        <ForgotPasswordForm />
      ) : (
        <div className="flex flex-col gap-4">
          <Alert>
            A recuperação de senha por email ainda não foi ligada neste ambiente, então nenhum link
            seria enviado. Fale com a administração do seu condomínio.
          </Alert>
          <Link
            href="/login"
            className="text-center text-sm font-medium text-primary hover:underline"
          >
            Voltar para o login
          </Link>
        </div>
      )}
    </AuthLayout>
  );
}
