import type { APIRequestContext } from '@playwright/test';
import { E2E_PASSWORD } from './fixtures';

export interface Session {
  accessToken: string;
  refreshToken: string;
}

export async function login(request: APIRequestContext, email: string): Promise<Session> {
  const response = await request.post('/api/v1/auth/login', {
    data: { email, password: E2E_PASSWORD },
  });
  if (!response.ok()) {
    throw new Error(`login falhou para ${email}: ${response.status()}`);
  }
  return (await response.json()) as Session;
}

export function authHeaders(session: Session, condominiumId?: string): Record<string, string> {
  return {
    authorization: `Bearer ${session.accessToken}`,
    ...(condominiumId ? { 'x-condominium-id': condominiumId } : {}),
  };
}
