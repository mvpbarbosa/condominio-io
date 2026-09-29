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
  CONDOMINIUM_DOCUMENT_TAKEN: HttpStatus.CONFLICT,
  BLOCK_NAME_TAKEN: HttpStatus.CONFLICT,
  UNIT_IDENTIFIER_TAKEN: HttpStatus.CONFLICT,
  CONDOMINIUM_NOT_FOUND: HttpStatus.NOT_FOUND,
  BLOCK_NOT_FOUND: HttpStatus.NOT_FOUND,
  TENANT_NOT_ACTIVE: HttpStatus.CONFLICT,
  PERSON_UNIT_CONFLICT: HttpStatus.CONFLICT,
  PERSON_UNIT_DUPLICATED: HttpStatus.CONFLICT,
  PERSON_UNIT_ALREADY_ENDED: HttpStatus.CONFLICT,
  PERSON_UNIT_NOT_FOUND: HttpStatus.NOT_FOUND,
  RESIDENT_NOT_FOUND: HttpStatus.NOT_FOUND,
  UNIT_NOT_FOUND: HttpStatus.NOT_FOUND,
  REQUEST_NOT_FOUND: HttpStatus.NOT_FOUND,
  REQUEST_ALREADY_REVIEWED: HttpStatus.CONFLICT,
  SPACE_NOT_FOUND: HttpStatus.NOT_FOUND,
  SPACE_NAME_TAKEN: HttpStatus.CONFLICT,
  SPACE_INACTIVE: HttpStatus.CONFLICT,
  SPACE_BLOCK_CONFLICT: HttpStatus.CONFLICT,
  EMAIL_ALREADY_REGISTERED: HttpStatus.CONFLICT,
  // Convite inválido e convite expirado respondem 400 com codes distintos: a rota é pública e
  // não deve virar oráculo de tokens existentes.
  INVITATION_INVALID: HttpStatus.BAD_REQUEST,
  INVITATION_EXPIRED: HttpStatus.BAD_REQUEST,
  ROLE_PERMISSION_SCOPE: HttpStatus.BAD_REQUEST,
};

export const DEFAULT_DOMAIN_ERROR_STATUS: number = HttpStatus.BAD_REQUEST;

export function statusForDomainCode(code: string): number {
  return STATUS_BY_DOMAIN_CODE[code] ?? DEFAULT_DOMAIN_ERROR_STATUS;
}
