import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContextStore {
  requestId: string;
  userId?: string;
  tenantId?: string;
}

const storage = new AsyncLocalStorage<RequestContextStore>();

// Quem agiu e em qual requisição, disponível para quem roda na mesma cadeia assíncrona: é assim que
// o listener de auditoria sabe o ator de um evento que não carrega essa informação (ADR-0019).
export const RequestContext = {
  run<T>(store: RequestContextStore, operation: () => T): T {
    return storage.run(store, operation);
  },

  current(): RequestContextStore | undefined {
    return storage.getStore();
  },

  // Preenchido pelo guard de autenticação; antes dele a requisição ainda é anônima.
  setActor(userId: string, tenantId: string): void {
    const store = storage.getStore();
    if (!store) return;
    store.userId = userId;
    store.tenantId = tenantId;
  },
};
