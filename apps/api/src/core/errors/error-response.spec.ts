import {
  ConflictException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  MethodNotAllowedException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { describe, expect, it } from 'vitest';
import { DomainError, InvalidValueError } from '../../shared/domain/domain-error';
import { InvalidCredentialsError } from '../../modules/identity/domain/errors';
import { buildErrorResponse } from './error-response';
import { RequestValidationException } from './request-validation.exception';

const REQUEST_ID = 'req-123';

describe('buildErrorResponse', () => {
  it('mapeia NotFoundException para NOT_FOUND com requestId', () => {
    expect(buildErrorResponse(new NotFoundException('Space not found'), REQUEST_ID)).toEqual({
      status: 404,
      body: { code: 'NOT_FOUND', message: 'Space not found', requestId: REQUEST_ID },
    });
  });

  it('não ecoa a URL requisitada quando a rota não existe', () => {
    const exception = new NotFoundException(
      'Cannot GET /api/v1/invitations/tok_123/accept?token=x',
    );

    expect(buildErrorResponse(exception, REQUEST_ID).body.message).toBe('Route not found');
  });

  it('preserva o code de negócio informado na exceção', () => {
    const exception = new HttpException(
      { code: 'RESERVATION_CONFLICT', message: 'Selected period is unavailable' },
      HttpStatus.CONFLICT,
    );

    expect(buildErrorResponse(exception, REQUEST_ID).body).toEqual({
      code: 'RESERVATION_CONFLICT',
      message: 'Selected period is unavailable',
      requestId: REQUEST_ID,
    });
  });

  it('usa CONFLICT quando a exceção 409 não informa code', () => {
    expect(buildErrorResponse(new ConflictException(), REQUEST_ID).body.code).toBe('CONFLICT');
  });

  it('inclui os detalhes por campo em erros de validação', () => {
    const details = [{ field: 'guests', messages: ['guests must not be less than 1'] }];

    expect(buildErrorResponse(new RequestValidationException(details), REQUEST_ID)).toEqual({
      status: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        requestId: REQUEST_ID,
        details,
      },
    });
  });

  it('mapeia o rate limit para TOO_MANY_REQUESTS', () => {
    const { status, body } = buildErrorResponse(new ThrottlerException(), REQUEST_ID);

    expect(status).toBe(429);
    expect(body.code).toBe('TOO_MANY_REQUESTS');
  });

  it('mapeia outros 4xx para REQUEST_ERROR', () => {
    expect(buildErrorResponse(new MethodNotAllowedException(), REQUEST_ID).body.code).toBe(
      'REQUEST_ERROR',
    );
  });

  it('não expõe os detalhes internos de indisponibilidade', () => {
    const exception = new ServiceUnavailableException({
      status: 'error',
      error: { database: { status: 'down', message: 'connect ECONNREFUSED 10.0.0.5:5432' } },
    });

    expect(buildErrorResponse(exception, REQUEST_ID)).toEqual({
      status: 503,
      body: { code: 'SERVICE_UNAVAILABLE', message: 'Service unavailable', requestId: REQUEST_ID },
    });
  });

  it('não expõe a mensagem original de erros 5xx', () => {
    const exception = new InternalServerErrorException('password authentication failed');

    expect(buildErrorResponse(exception, REQUEST_ID).body.message).toBe('Internal server error');
  });

  it('trata erros desconhecidos como INTERNAL_ERROR genérico', () => {
    expect(buildErrorResponse(new Error('SELECT * FROM users'), REQUEST_ID)).toEqual({
      status: 500,
      body: { code: 'INTERNAL_ERROR', message: 'Internal server error', requestId: REQUEST_ID },
    });
  });

  it('trata JSON malformado no corpo como erro de validação', () => {
    const parseError = Object.assign(new SyntaxError('Unexpected token'), {
      status: 400,
      type: 'entity.parse.failed',
    });

    expect(buildErrorResponse(parseError, REQUEST_ID)).toEqual({
      status: 400,
      body: { code: 'VALIDATION_ERROR', message: 'Malformed request body', requestId: REQUEST_ID },
    });
  });

  it('trata corpo acima do limite como PAYLOAD_TOO_LARGE', () => {
    const tooLarge = Object.assign(new Error('request entity too large'), {
      status: 413,
      type: 'entity.too.large',
    });

    expect(buildErrorResponse(tooLarge, REQUEST_ID).body).toEqual({
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request body too large',
      requestId: REQUEST_ID,
    });
  });
  it('mapeia erro de domínio para o status do code', () => {
    expect(buildErrorResponse(new InvalidCredentialsError(), REQUEST_ID)).toEqual({
      status: 401,
      body: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials', requestId: REQUEST_ID },
    });
  });

  it('usa 400 para code de domínio sem mapeamento', () => {
    class CustomDomainError extends DomainError {
      readonly code = 'SOMETHING_SPECIFIC';
    }

    const { status, body } = buildErrorResponse(new CustomDomainError('nope'), REQUEST_ID);

    expect(status).toBe(400);
    expect(body.code).toBe('SOMETHING_SPECIFIC');
  });

  it('inclui o campo em erro de valor inválido', () => {
    const { status, body } = buildErrorResponse(
      new InvalidValueError('cpf', 'formato inesperado'),
      REQUEST_ID,
    );

    expect(status).toBe(400);
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(body.details).toEqual([
      { field: 'cpf', messages: ['cpf is invalid: formato inesperado'] },
    ]);
  });
});
