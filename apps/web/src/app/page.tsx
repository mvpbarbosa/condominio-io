import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE } from '@/lib/session/config';

export default async function Home(): Promise<never> {
  const store = await cookies();
  redirect(store.has(SESSION_COOKIE) ? '/painel' : '/login');
}
