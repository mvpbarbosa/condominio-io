import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';
import { SESSION_COOKIE } from '@/lib/session/config';

// O cookie de sessão só indica que há login; se os tokens tiverem acabado, a primeira chamada ao
// proxy responde 401 e a tela volta para o login.
export default async function AuthenticatedLayout({ children }: { children: ReactNode }) {
  const store = await cookies();
  if (!store.has(SESSION_COOKIE)) {
    redirect('/login');
  }
  return <AppShell>{children}</AppShell>;
}
