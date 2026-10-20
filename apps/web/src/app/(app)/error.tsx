'use client';

import { TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/surface';

// Falha inesperada ao montar uma tela: o menu continua no lugar e a pessoa tenta de novo ou volta
// ao painel, em vez de ficar numa página em branco.
export default function AppError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <Card className="mx-auto mt-6 flex max-w-md flex-col items-center gap-4 text-center">
      <TriangleAlert aria-hidden className="h-8 w-8 text-destructive" />
      <div>
        <h1 className="text-lg font-semibold">Algo deu errado nesta tela</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tente de novo. Se o problema continuar, recarregue a página.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>Tentar de novo</Button>
        <Link
          href="/painel"
          className="inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium hover:bg-muted"
        >
          Ir para o painel
        </Link>
      </div>
    </Card>
  );
}
