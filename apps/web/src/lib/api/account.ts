import { useMutation } from '@tanstack/react-query';
import { api, sessionRequest } from './client';

export type ChangeResult = 'signed-in' | 'signed-out';

// A API derruba todas as sessões do usuário ao trocar a senha (ADR-0025). A tela entra de novo com
// a senha nova para quem trocou continuar onde estava; se essa entrada falhar, a senha já mudou e
// a pessoa só precisa entrar de novo.
export function useChangePassword(email: string) {
  return useMutation({
    mutationFn: async (input: {
      currentPassword: string;
      newPassword: string;
    }): Promise<ChangeResult> => {
      await api<void>('me/password', { method: 'POST', body: input });
      const { newPassword } = input;
      try {
        await sessionRequest('/api/session', 'POST', { email, password: newPassword });
        return 'signed-in';
      } catch {
        return 'signed-out';
      }
    },
  });
}
