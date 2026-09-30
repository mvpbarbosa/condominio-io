// Endereço da API visto pelo servidor do Next; o navegador nunca fala direto com ela (ADR-0023).
export function apiBaseUrl(): string {
  return `${(process.env.API_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/api/v1`;
}

export const ACCESS_COOKIE = 'cio_at';
export const REFRESH_COOKIE = 'cio_rt';
// Só diz que há sessão, para as páginas redirecionarem sem consultar a API.
export const SESSION_COOKIE = 'cio_session';

// Em produção o cookie só trafega em HTTPS; o E2E roda em http://127.0.0.1 e desliga pelo ambiente.
export function secureCookies(): boolean {
  const configured = process.env.COOKIE_SECURE;
  if (configured !== undefined) return configured === 'true';
  return process.env.NODE_ENV === 'production';
}
