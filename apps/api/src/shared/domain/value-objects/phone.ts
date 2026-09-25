import { InvalidValueError } from '../domain-error';

const BRAZIL_COUNTRY_CODE = '55';
const E164 = /^\+[1-9]\d{7,14}$/;

// Números sem código de país são tratados como brasileiros, que é o escopo do MVP.
export class Phone {
  private constructor(readonly value: string) {}

  static create(input: string): Phone {
    const trimmed = input.trim();
    const digits = trimmed.replace(/\D/g, '');
    const isBrazilianLocal = digits.length === 10 || digits.length === 11;

    // Sem código de país só vale número local brasileiro; o resto exige o prefixo internacional.
    if (!trimmed.startsWith('+') && !isBrazilianLocal) {
      throw new InvalidValueError('phone', 'formato inesperado');
    }

    const e164 = trimmed.startsWith('+') ? `+${digits}` : `+${BRAZIL_COUNTRY_CODE}${digits}`;

    if (!E164.test(e164)) {
      throw new InvalidValueError('phone', 'formato inesperado');
    }
    return new Phone(e164);
  }

  get last4(): string {
    return this.value.slice(-4);
  }

  equals(other: Phone): boolean {
    return this.value === other.value;
  }

  toString(): string {
    return this.value;
  }
}
