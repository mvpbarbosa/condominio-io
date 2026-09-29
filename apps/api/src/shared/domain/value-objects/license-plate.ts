import { InvalidValueError } from '../domain-error';

// Placa antiga (ABC1234) e Mercosul (ABC1D23). A placa identifica o veículo visitante (RN-030).
const OLD_FORMAT = /^[A-Z]{3}\d{4}$/;
const MERCOSUL_FORMAT = /^[A-Z]{3}\d[A-Z]\d{2}$/;

export class LicensePlate {
  private constructor(readonly value: string) {}

  static create(input: string): LicensePlate {
    const value = input.toUpperCase().replace(/[\s-]/g, '');
    if (!OLD_FORMAT.test(value) && !MERCOSUL_FORMAT.test(value)) {
      throw new InvalidValueError('plate', 'formato de placa inesperado');
    }
    return new LicensePlate(value);
  }

  get isMercosul(): boolean {
    return MERCOSUL_FORMAT.test(this.value);
  }

  equals(other: LicensePlate): boolean {
    return this.value === other.value;
  }

  toString(): string {
    return this.value;
  }

  toJSON(): string {
    return this.value;
  }
}
