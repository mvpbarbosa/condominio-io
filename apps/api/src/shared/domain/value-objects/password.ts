import { InvalidValueError } from '../domain-error';

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;

// Comprimento mínimo sem regra de composição, seguindo a recomendação atual do NIST: exigir
// símbolo e maiúscula empurra o usuário para senhas previsíveis (ADR-0010).
export class Password {
  private constructor(readonly value: string) {}

  static create(input: string): Password {
    if (input.length < MIN_PASSWORD_LENGTH || input.length > MAX_PASSWORD_LENGTH) {
      throw new InvalidValueError('password', 'tamanho fora do permitido');
    }
    if (input.trim().length === 0) {
      throw new InvalidValueError('password', 'não pode ser só espaços');
    }
    return new Password(input);
  }

  // Nunca expõe o valor por serialização acidental.
  toString(): string {
    return '[REDACTED]';
  }

  toJSON(): string {
    return '[REDACTED]';
  }
}
