import { HttpException, HttpStatus } from '@nestjs/common';
import { DomainError, InvalidValueError } from '../../shared/domain/domain-error';
import { ErrorCode } from './error-code';
import { statusForDomainCode } from './domain-error-status';
import type { FieldViolation } from './request-validation.exception';

export interface ErrorBody {
  code: string;
  message: string;
  requestId: string;
  details?: FieldViolation[];
}

export interface ErrorResponse {
  status: number;
  body: ErrorBody;
}

interface ExceptionPayload {
  code?: unknown;
  message?: unknown;
  details?: unknown;
}

const INTERNAL_SERVER_ERROR: number = HttpStatus.INTERNAL_SERVER_ERROR;
const SERVICE_UNAVAILABLE: number = HttpStatus.SERVICE_UNAVAILABLE;
const PAYLOAD_TOO_LARGE: number = HttpStatus.PAYLOAD_TOO_LARGE;

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.VALIDATION_ERROR,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: ErrorCode.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ErrorCode.NOT_FOUND,
  [HttpStatus.CONFLICT]: ErrorCode.CONFLICT,
  [HttpStatus.PAYLOAD_TOO_LARGE]: ErrorCode.PAYLOAD_TOO_LARGE,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCode.TOO_MANY_REQUESTS,
  [HttpStatus.SERVICE_UNAVAILABLE]: ErrorCode.SERVICE_UNAVAILABLE,
};

export function isServerError(status: number): boolean {
  return status >= INTERNAL_SERVER_ERROR;
}

function codeFor(status: number): string {
  return (
    CODE_BY_STATUS[status] ??
    (isServerError(status) ? ErrorCode.INTERNAL_ERROR : ErrorCode.REQUEST_ERROR)
  );
}

function serverErrorMessage(status: number): string {
  return status === SERVICE_UNAVAILABLE ? 'Service unavailable' : 'Internal server error';
}

// O 404 padrão do roteador ecoa a URL completa, que pode conter tokens.
const UNMATCHED_ROUTE_MESSAGE = /^Cannot [A-Z]+ \//;

function readMessage(message: unknown): string | undefined {
  if (typeof message === 'string') {
    return UNMATCHED_ROUTE_MESSAGE.test(message) ? 'Route not found' : message;
  }
  if (Array.isArray(message)) return message.map(String).join('; ');
  return undefined;
}

function isBodyParserError(exception: unknown): exception is { status: number; type: string } {
  return (
    typeof exception === 'object' &&
    exception !== null &&
    'status' in exception &&
    typeof exception.status === 'number' &&
    'type' in exception &&
    typeof exception.type === 'string'
  );
}

function fromHttpException(exception: HttpException, requestId: string): ErrorResponse {
  const status = exception.getStatus();
  const raw = exception.getResponse();
  const payload: ExceptionPayload = typeof raw === 'object' && raw !== null ? raw : {};

  const body: ErrorBody = {
    code: typeof payload.code === 'string' ? payload.code : codeFor(status),
    message: isServerError(status)
      ? serverErrorMessage(status)
      : (readMessage(payload.message) ?? exception.message),
    requestId,
  };
  if (!isServerError(status) && Array.isArray(payload.details)) {
    body.details = payload.details as FieldViolation[];
  }
  return { status, body };
}

// Erros de domínio carregam code estável e mensagem sem dado do cliente (ADR-0007), por isso a
// mensagem pode ir para a resposta.
function fromDomainError(exception: DomainError, requestId: string): ErrorResponse {
  const body: ErrorBody = {
    code: exception.code,
    message: exception.message,
    requestId,
  };
  if (exception instanceof InvalidValueError) {
    body.details = [{ field: exception.field, messages: [exception.message] }];
  }
  return { status: statusForDomainCode(exception.code), body };
}

export function buildErrorResponse(exception: unknown, requestId: string): ErrorResponse {
  if (exception instanceof HttpException) {
    return fromHttpException(exception, requestId);
  }
  if (exception instanceof DomainError) {
    return fromDomainError(exception, requestId);
  }
  if (isBodyParserError(exception) && !isServerError(exception.status)) {
    const message =
      exception.status === PAYLOAD_TOO_LARGE ? 'Request body too large' : 'Malformed request body';
    return {
      status: exception.status,
      body: { code: codeFor(exception.status), message, requestId },
    };
  }
  return {
    status: INTERNAL_SERVER_ERROR,
    body: {
      code: ErrorCode.INTERNAL_ERROR,
      message: serverErrorMessage(INTERNAL_SERVER_ERROR),
      requestId,
    },
  };
}
