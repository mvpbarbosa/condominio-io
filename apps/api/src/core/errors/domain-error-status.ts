import { HttpStatus } from '@nestjs/common';

// Tradução de code de domínio para status HTTP. Um code sem entrada aqui responde 400, nunca 500:
// erro de regra de negócio é problema da requisição, não falha do servidor.
const STATUS_BY_DOMAIN_CODE: Record<string, number> = {
  VALIDATION_ERROR: HttpStatus.BAD_REQUEST,
  INVALID_CREDENTIALS: HttpStatus.UNAUTHORIZED,
  SESSION_INVALID: HttpStatus.UNAUTHORIZED,
  SESSION_REUSE_DETECTED: HttpStatus.UNAUTHORIZED,
  USER_BLOCKED: HttpStatus.FORBIDDEN,
  USER_NOT_ACTIVE: HttpStatus.FORBIDDEN,
  SYSTEM_ROLE_IMMUTABLE: HttpStatus.FORBIDDEN,
  ROLE_NAME_TAKEN: HttpStatus.CONFLICT,
  ROLE_PERMISSION_SCOPE: HttpStatus.BAD_REQUEST,
};

export const DEFAULT_DOMAIN_ERROR_STATUS: number = HttpStatus.BAD_REQUEST;

export function statusForDomainCode(code: string): number {
  return STATUS_BY_DOMAIN_CODE[code] ?? DEFAULT_DOMAIN_ERROR_STATUS;
}
