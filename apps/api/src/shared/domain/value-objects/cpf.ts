import { InvalidValueError } from '../domain-error';

const ONLY_DIGITS = /^\d{11}$/;
const REPEATED_DIGITS = /^(\d)\1{10}$/;

function checkDigit(digits: string, length: number): number {
  let sum = 0;
  for (let index = 0; index < length; index += 1) {
    sum += Number(digits[index]) * (length + 1 - index);
  }
  const remainder = (sum * 10) % 11;
  return remainder === 10 ? 0 : remainder;
}

// Guarda apenas os dígitos. O hash com segredo fica no CpfHasher, na infraestrutura (ADR-0004).
export class Cpf {
  private constructor(readonly digits: string) {}

  static create(input: string): Cpf {
    const digits = input.replace(/\D/g, '');
    if (!ONLY_DIGITS.test(digits) || REPEATED_DIGITS.test(digits)) {
      throw new InvalidValueError('cpf', 'formato inesperado');
    }
    if (
      checkDigit(digits, 9) !== Number(digits[9]) ||
      checkDigit(digits, 10) !== Number(digits[10])
    ) {
      throw new InvalidValueError('cpf', 'dígito verificador inválido');
    }
    return new Cpf(digits);
  }

  get last4(): string {
    return this.digits.slice(-4);
  }

  get masked(): string {
    return `***.***.${this.digits.slice(6, 9)}-${this.digits.slice(9)}`;
  }

  equals(other: Cpf): boolean {
    return this.digits === other.digits;
  }

  // Evita que o CPF completo vaze em log ou resposta serializada por engano.
  toString(): string {
    return this.masked;
  }

  toJSON(): string {
    return this.masked;
  }
}
