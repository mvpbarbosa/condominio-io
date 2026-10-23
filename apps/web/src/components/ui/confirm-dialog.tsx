'use client';

import { TriangleAlert } from 'lucide-react';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';

export interface ConfirmOptions {
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'destructive';
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Confirm | undefined>(undefined);

interface Pending {
  options: ConfirmOptions;
  resolve: (confirmed: boolean) => void;
}

// Confirmação antes de ação que muda ou tira algo. O <dialog> nativo prende o foco na janela e
// fecha com Esc; a tela só espera a resposta: `if (await confirm({...})) agir()`.
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending>();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!pending || !element || element.open) return;
    if (typeof element.showModal === 'function') element.showModal();
    else element.setAttribute('open', '');
  }, [pending]);

  const confirm = useCallback<Confirm>(
    (options) => new Promise<boolean>((resolve) => setPending({ options, resolve })),
    [],
  );

  const close = (confirmed: boolean) => {
    pending?.resolve(confirmed);
    setPending(undefined);
    const element = dialog.current;
    if (element?.open) {
      if (typeof element.close === 'function') element.close();
      else element.removeAttribute('open');
    }
  };

  const options = pending?.options;
  const destructive = options?.tone !== 'primary';
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <dialog
        ref={dialog}
        aria-labelledby="confirm-title"
        aria-describedby={options?.description ? 'confirm-description' : undefined}
        onCancel={(event) => {
          event.preventDefault();
          close(false);
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-border bg-card p-0 text-foreground shadow-xl backdrop:bg-black/40"
      >
        {options ? (
          <div className="flex flex-col gap-4 p-6">
            <div className="flex gap-3">
              <span
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                  destructive ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary',
                )}
              >
                <TriangleAlert aria-hidden className="h-4 w-4" />
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <h2 id="confirm-title" className="text-base font-semibold">
                  {options.title}
                </h2>
                {options.description ? (
                  <div id="confirm-description" className="text-sm text-muted-foreground">
                    {options.description}
                  </div>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => close(false)}>
                {options.cancelLabel ?? 'Voltar'}
              </Button>
              <Button
                variant={destructive ? 'destructive' : 'primary'}
                autoFocus
                onClick={() => close(true)}
              >
                {options.confirmLabel}
              </Button>
            </div>
          </div>
        ) : null}
      </dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): Confirm {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error('useConfirm precisa estar dentro de ConfirmProvider');
  return confirm;
}
