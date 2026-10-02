import type { Metadata } from 'next';
import { AuthLayout } from '@/components/auth-layout';
import { AcceptInvitationForm } from './accept-invitation-form';

export const metadata: Metadata = { title: 'Primeiro acesso', referrer: 'no-referrer' };

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <AuthLayout
      title="Bem-vindo ao Condomín.io"
      subtitle="Você recebeu um convite. Crie sua senha para entrar."
    >
      <AcceptInvitationForm token={token} />
    </AuthLayout>
  );
}
