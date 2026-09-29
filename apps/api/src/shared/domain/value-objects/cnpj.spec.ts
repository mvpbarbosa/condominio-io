import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../domain-error';
import { Cnpj } from './cnpj';

describe('Cnpj', () => {
  it('aceita CNPJ válido com e sem máscara', () => {
    expect(Cnpj.create('11.222.333/0001-81').digits).toBe('11222333000181');
    expect(Cnpj.create('11222333000181').digits).toBe('11222333000181');
  });

  it('formata para exibição', () => {
    expect(Cnpj.create('11222333000181').formatted).toBe('11.222.333/0001-81');
  });

  it('recusa quantidade de dígitos diferente de 14', () => {
    expect(() => Cnpj.create('1122233300018')).toThrow(InvalidValueError);
  });

  it('recusa dígitos repetidos', () => {
    expect(() => Cnpj.create('11111111111111')).toThrow(InvalidValueError);
  });

  it('recusa dígito verificador inválido', () => {
    expect(() => Cnpj.create('11222333000182')).toThrow(InvalidValueError);
  });

  it('compara por dígitos', () => {
    expect(Cnpj.create('11222333000181').equals(Cnpj.create('11.222.333/0001-81'))).toBe(true);
  });

  it('serializa só os dígitos e exibe formatado', () => {
    const document = Cnpj.create('11222333000181');

    expect(JSON.stringify({ document })).toBe('{"document":"11222333000181"}');
    expect(String(document)).toBe('11.222.333/0001-81');
  });
});
