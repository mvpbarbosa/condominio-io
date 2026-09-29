import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../domain-error';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, Password } from './password';

describe('Password', () => {
  it('aceita senha dentro do tamanho permitido', () => {
    const password = Password.create('senha-bem-forte');

    expect(password.value).toBe('senha-bem-forte');
  });

  it('rejeita senha curta', () => {
    expect(() => Password.create('a'.repeat(MIN_PASSWORD_LENGTH - 1))).toThrow(InvalidValueError);
  });

  it('rejeita senha longa', () => {
    expect(() => Password.create('a'.repeat(MAX_PASSWORD_LENGTH + 1))).toThrow(InvalidValueError);
  });

  it('rejeita senha só de espaços', () => {
    expect(() => Password.create(' '.repeat(MIN_PASSWORD_LENGTH + 2))).toThrow(InvalidValueError);
  });

  it('não expõe o valor em serialização nem em string', () => {
    const password = Password.create('senha-bem-forte');

    expect(String(password)).toBe('[REDACTED]');
    expect(JSON.stringify({ password })).toBe('{"password":"[REDACTED]"}');
  });
});
