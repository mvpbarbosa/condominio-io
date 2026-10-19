import { LoaderCircle, RefreshCw } from 'lucide-react';
import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-xl border border-border bg-card p-5 shadow-sm', className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn('text-base font-semibold', className)} {...props} />;
}

const tones = {
  info: 'border-border bg-muted text-foreground',
  error: 'border-destructive/30 bg-destructive/10 text-destructive',
  success: 'border-success/30 bg-success/10 text-success',
} as const;

export function Alert({
  tone = 'info',
  children,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('rounded-lg border px-4 py-3 text-sm', tones[tone])}
    >
      {children}
    </div>
  );
}

// Falha ao carregar dados: além da mensagem, deixa a pessoa tentar de novo sem recarregar a página.
export function RetryAlert({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm',
        tones.error,
      )}
    >
      <span>{message}</span>
      <Button size="sm" variant="secondary" onClick={onRetry}>
        <RefreshCw aria-hidden className="h-4 w-4" />
        Tentar de novo
      </Button>
    </div>
  );
}

const badgeTones = {
  neutral: 'bg-muted text-muted-foreground',
  primary: 'bg-primary/10 text-primary',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/15 text-foreground',
  danger: 'bg-destructive/10 text-destructive',
} as const;

export type BadgeTone = keyof typeof badgeTones;

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
        badgeTones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export function LoadingState({ children = 'Carregando...' }: { children?: ReactNode }) {
  return (
    <p className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
      <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />
      {children}
    </p>
  );
}

// O que a lista mostra quando não tem linha: carregando, falhou (a mensagem fica no alerta acima)
// ou vazia de verdade. Sem isso, uma falha aparecia como "nenhum item".
export function ListStatus({
  pending,
  failed,
  empty,
}: {
  pending: boolean;
  failed: boolean;
  empty: ReactNode;
}) {
  if (pending) return <LoadingState />;
  return <EmptyState>{failed ? 'Lista indisponível no momento.' : empty}</EmptyState>;
}
