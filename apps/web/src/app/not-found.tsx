import { SearchX } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Página não encontrada' };

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <SearchX aria-hidden className="h-6 w-6" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold">Página não encontrada</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            O endereço pode ter mudado ou o conteúdo não existe mais.
          </p>
        </div>
        <Link
          href="/painel"
          className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Ir para o painel
        </Link>
      </div>
    </main>
  );
}
