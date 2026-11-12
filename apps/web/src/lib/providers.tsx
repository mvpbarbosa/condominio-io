'use client';

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { ConfirmProvider } from '@/components/ui/confirm-dialog';
import { Toaster } from '@/components/ui/toaster';
import { ApiError, isTransient } from './api/client';
import { showToast } from './toast';

// Mensagem de sucesso declarada na própria mutation (meta.success), mostrada num aviso quando ela
// termina; a função recebe as variáveis para a ação que tem mais de um desfecho.
declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: { success?: string | ((variables: never) => string) };
  }
}

// Sessão que acabou no meio do uso (logout em outra aba, tenant suspenso) volta para o login com
// carregamento completo, que descarta o estado da tela de quem saiu.
function redirectOnSessionEnd(error: unknown): void {
  if (error instanceof ApiError && error.status === 401 && typeof window !== 'undefined') {
    const login = new URL('/login', window.location.origin);
    login.searchParams.set('next', window.location.pathname);
    window.location.assign(login.toString());
  }
}

function successMessage(success: unknown, variables: unknown): string | undefined {
  if (typeof success === 'function') return (success as (input: unknown) => string)(variables);
  return typeof success === 'string' ? success : undefined;
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({ onError: redirectOnSessionEnd }),
        mutationCache: new MutationCache({
          onError: redirectOnSessionEnd,
          onSuccess: (_data, variables, _context, mutation) => {
            const message = successMessage(mutation.meta?.success, variables);
            if (message) showToast(message);
          },
        }),
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: (failures, error) => isTransient(error) && failures < 2,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <ConfirmProvider>{children}</ConfirmProvider>
      <Toaster />
    </QueryClientProvider>
  );
}
