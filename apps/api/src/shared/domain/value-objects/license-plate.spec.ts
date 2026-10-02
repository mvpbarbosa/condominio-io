import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../domain-error';
import { LicensePlate } from './license-plate';

describe('LicensePlate', () => {
  it('aceita placa antiga e Mercosul, normalizando caixa, espaço e hífen', () => {
    expect(LicensePlate.create('abc-1234').value).toBe('ABC1234');
    expect(LicensePlate.create(' abc 1d23 ').value).toBe('ABC1D23');
  });

  it('distingue o padrão Mercosul', () => {
    expect(LicensePlate.create('ABC1D23').isMercosul).toBe(true);
    expect(LicensePlate.create('ABC1234').isMercosul).toBe(false);
  });

  it('recusa formato fora dos dois padrões', () => {
    for (const plate of ['AB1234', 'ABCD123', 'ABC12345', '1234ABC', 'ABC1DD3']) {
      expect(() => LicensePlate.create(plate)).toThrow(InvalidValueError);
    }
  });

  it('compara pelo valor normalizado', () => {
    expect(LicensePlate.create('abc-1d23').equals(LicensePlate.create('ABC1D23'))).toBe(true);
  });
});
