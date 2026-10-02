export const REDACTED = '[REDACTED]';

export const REDACTED_LOG_PATHS = [
  'password',
  'passwordHash',
  'token',
  'refreshToken',
  'cpf',
  '*.password',
  '*.passwordHash',
  '*.token',
  '*.refreshToken',
  '*.cpf',
];

const SENSITIVE_PATH_SEGMENTS = [/(\/invitations\/)[^/]+/g];

// Query strings são descartadas porque podem carregar tokens.
export function sanitizeUrl(url: string | undefined): string {
  const path = (url ?? '').split('?')[0];
  return SENSITIVE_PATH_SEGMENTS.reduce(
    (current, pattern) => current.replace(pattern, `$1${REDACTED}`),
    path,
  );
}
