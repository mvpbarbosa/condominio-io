import { describe, expect, it } from 'vitest';
import { Cpf } from './cpf';

const VALID = '52998224725';

describe('Cpf', () => {
  it('aceita CPF válido com ou sem máscara', () => {
    expect(Cpf.create('529.982.247-25').digits).toBe(VALID);
    expect(Cpf.create(VALID).digits).toBe(VALID);
  });

  it('rejeita dígito verificador inválido', () => {
    expect(() => Cpf.create('52998224724')).toThrow('dígito verificador inválido');
  });

  it.each(['', '123', '1234567890a', '11111111111', '00000000000'])('rejeita %j', (input) => {
    expect(() => Cpf.create(input)).toThrow('cpf is invalid');
  });

  it('expõe somente os últimos dígitos e a versão mascarada', () => {
    const cpf = Cpf.create(VALID);

    expect(cpf.last4).toBe('4725');
    expect(cpf.masked).toBe('***.***.247-25');
  });

  it('não serializa o CPF completo', () => {
    const cpf = Cpf.create(VALID);

    expect(String(cpf)).toBe('***.***.247-25');
    expect(JSON.stringify({ cpf })).not.toContain(VALID);
  });
});
