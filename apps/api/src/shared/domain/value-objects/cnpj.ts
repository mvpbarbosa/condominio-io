import { InvalidValueError } from '../domain-error';

const ONLY_DIGITS = /^\d{14}$/;
const REPEATED_DIGITS = /^(\d)\1{13}$/;
const FIRST_WEIGHTS = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const SECOND_WEIGHTS = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

function checkDigit(digits: string, weights: number[]): number {
  const sum = weights.reduce((total, weight, index) => total + Number(digits[index]) * weight, 0);
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

// CNPJ do condomínio. Diferente do CPF, não é dado pessoal: fica em texto e é exibido inteiro.
export class Cnpj {
  private constructor(readonly digits: string) {}

  static create(input: string): Cnpj {
    const digits = input.replace(/\D/g, '');
    if (!ONLY_DIGITS.test(digits) || REPEATED_DIGITS.test(digits)) {
      throw new InvalidValueError('document', 'formato inesperado');
    }
    if (
      checkDigit(digits, FIRST_WEIGHTS) !== Number(digits[12]) ||
      checkDigit(digits, SECOND_WEIGHTS) !== Number(digits[13])
    ) {
      throw new InvalidValueError('document', 'dígito verificador inválido');
    }
    return new Cnpj(digits);
  }

  get formatted(): string {
    const parts = [
      this.digits.slice(0, 2),
      this.digits.slice(2, 5),
      this.digits.slice(5, 8),
      this.digits.slice(8, 12),
      this.digits.slice(12),
    ];
    return `${parts[0]}.${parts[1]}.${parts[2]}/${parts[3]}-${parts[4]}`;
  }

  equals(other: Cnpj): boolean {
    return this.digits === other.digits;
  }

  toString(): string {
    return this.formatted;
  }

  toJSON(): string {
    return this.digits;
  }
}
