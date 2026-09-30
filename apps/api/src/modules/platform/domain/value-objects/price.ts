import { InvalidValueError } from '../../../../shared/domain/domain-error';

const PRICE = /^\d{1,8}(\.\d{1,2})?$/;

// Preço em reais com até duas casas, em texto para não passar por ponto flutuante.
export class Price {
  private constructor(readonly value: string) {}

  static create(raw: string): Price {
    const trimmed = raw.trim();
    if (!PRICE.test(trimmed)) {
      throw new InvalidValueError('price', 'use até duas casas decimais, sem sinal');
    }
    const [units, cents = ''] = trimmed.split('.');
    return new Price(`${Number(units)}.${cents.padEnd(2, '0')}`);
  }

  equals(other: Price): boolean {
    return this.value === other.value;
  }
}
