'use client';

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { ApiError } from './api/client';

// Sessão que acabou no meio do uso (logout em outra aba, tenant suspenso) volta para o login com
// carregamento completo, que descarta o estado da tela de quem saiu.
function redirectOnSessionEnd(error: unknown): void {
  if (error instanceof ApiError && error.status === 401 && typeof window !== 'undefined') {
    const login = new URL('/login', window.location.origin);
    login.searchParams.set('next', window.location.pathname);
    window.location.assign(login.toString());
  }
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({ onError: redirectOnSessionEnd }),
        mutationCache: new MutationCache({ onError: redirectOnSessionEnd }),
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: (failures, error) =>
              !(error instanceof ApiError && error.status < 500) && failures < 2,
          },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
