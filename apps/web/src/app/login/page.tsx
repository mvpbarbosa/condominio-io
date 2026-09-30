import type { Metadata } from 'next';
import { AuthLayout } from '@/components/auth-layout';
import { safeNext } from '@/lib/navigation';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Entrar' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  return (
    <AuthLayout title="Condomín.io" subtitle="Entre para acessar o seu condomínio.">
      <LoginForm next={safeNext(next)} />
    </AuthLayout>
  );
}
