'use client';

import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { currentToasts, dismissToast, subscribeToasts, type Toast } from '@/lib/toast';
import { cn } from '@/lib/utils';

const NONE: Toast[] = [];

const ICONS = { success: CircleCheck, error: CircleAlert, info: Info } as const;

const ICON_TONES = {
  success: 'text-success',
  error: 'text-destructive',
  info: 'text-primary',
} as const;

// A região fica sempre montada: leitor de tela só anuncia o que muda dentro de uma região que já
// existia quando o aviso chegou.
export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, currentToasts, () => NONE);
  return (
    <div
      role="region"
      aria-live="polite"
      aria-label="Avisos"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2 sm:left-auto sm:items-end"
    >
      {toasts.map((toast) => {
        const Icon = ICONS[toast.tone];
        return (
          <div
            key={toast.id}
            className="pointer-events-auto animate-toast-in motion-reduce:animate-none flex w-full max-w-sm items-start gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm shadow-lg"
          >
            <Icon aria-hidden className={cn('mt-0.5 h-4 w-4 shrink-0', ICON_TONES[toast.tone])} />
            <p className="min-w-0 flex-1">{toast.message}</p>
            <button
              type="button"
              aria-label="Fechar aviso"
              className="rounded text-muted-foreground hover:text-foreground"
              onClick={() => dismissToast(toast.id)}
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
