import { describe, expect, it } from 'vitest';
import { DomainError, InvalidValueError } from './domain-error';

describe('InvalidValueError', () => {
  it('é um DomainError com code estável', () => {
    const error = new InvalidValueError('email', 'formato inesperado');

    expect(error).toBeInstanceOf(DomainError);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.name).toBe('InvalidValueError');
    expect(error.field).toBe('email');
  });

  it('não repete o valor recebido na mensagem', () => {
    const error = new InvalidValueError('cpf', 'dígito verificador inválido');

    expect(error.message).toBe('cpf is invalid: dígito verificador inválido');
  });
});
