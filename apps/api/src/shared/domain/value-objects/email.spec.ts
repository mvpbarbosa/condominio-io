import { describe, expect, it } from 'vitest';
import { Email } from './email';

describe('Email', () => {
  it('normaliza espaços e maiúsculas', () => {
    expect(Email.create('  Morador@Condominio.IO  ').value).toBe('morador@condominio.io');
  });

  it('compara por valor normalizado', () => {
    expect(Email.create('a@b.com').equals(Email.create('A@B.COM'))).toBe(true);
  });

  it.each(['sem-arroba', 'a@b', 'a b@c.com', '', '@dominio.com'])('rejeita %j', (input) => {
    expect(() => Email.create(input)).toThrow('email is invalid');
  });

  it('rejeita email acima do limite de tamanho', () => {
    expect(() => Email.create(`${'a'.repeat(250)}@b.com`)).toThrow('email is invalid');
  });
});
