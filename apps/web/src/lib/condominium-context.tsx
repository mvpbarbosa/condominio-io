'use client';

import { useQuery } from '@tanstack/react-query';
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { api } from './api/client';
import type { Me, Membership } from './api/types';

const STORAGE_KEY = 'cio.condominiumId';

interface CondominiumContextValue {
  me: Me;
  memberships: Membership[];
  // Condomínio do contexto: vai no X-Condominium-Id de toda chamada escopada.
  membership?: Membership;
  selectCondominium: (condominiumId: string) => void;
  // Só para montar a tela; quem decide é a API, que confere a permissão em cada requisição.
  can: (permission: string) => boolean;
  canOnPlatform: (permission: string) => boolean;
}

const CondominiumContext = createContext<CondominiumContextValue | undefined>(undefined);

function readStored(): string | undefined {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => api<Me>('me') });
}

export function CondominiumProvider({ me, children }: { me: Me; children: ReactNode }) {
  const [selectedId, setSelectedId] = useState<string | undefined>(() =>
    typeof window === 'undefined' ? undefined : readStored(),
  );

  const selectCondominium = useCallback((condominiumId: string) => {
    setSelectedId(condominiumId);
    try {
      window.localStorage.setItem(STORAGE_KEY, condominiumId);
    } catch {
      // Navegação privada sem storage: a escolha vale só nesta aba.
    }
  }, []);

  const value = useMemo<CondominiumContextValue>(() => {
    const membership =
      me.memberships.find((item) => item.condominiumId === selectedId) ?? me.memberships[0];
    return {
      me,
      memberships: me.memberships,
      membership,
      selectCondominium,
      can: (permission) => membership?.permissions.includes(permission) ?? false,
      canOnPlatform: (permission) => me.platformPermissions.includes(permission),
    };
  }, [me, selectedId, selectCondominium]);

  return <CondominiumContext.Provider value={value}>{children}</CondominiumContext.Provider>;
}

export function useCondominium(): CondominiumContextValue {
  const context = useContext(CondominiumContext);
  if (!context) {
    throw new Error('useCondominium precisa estar dentro de CondominiumProvider');
  }
  return context;
}
