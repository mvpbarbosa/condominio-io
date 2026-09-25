import { describe, expect, it } from 'vitest';
import { Cpf } from '../../../../shared/domain/value-objects/cpf';
import { Phone } from '../../../../shared/domain/value-objects/phone';
import { Person } from './person';

const NOW = new Date('2026-09-25T12:00:00Z');
const base = { tenantId: 'tenant-1', fullName: 'Maria  da   Silva' };

describe('Person', () => {
  it('normaliza espaços do nome', () => {
    expect(Person.create(base, NOW).fullName).toBe('Maria da Silva');
  });

  it('gera id quando não recebe um', () => {
    expect(Person.create(base, NOW).id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('aceita pessoa sem conta, sem CPF e sem telefone', () => {
    const person = Person.create(base, NOW);

    expect(person.cpf).toBeUndefined();
    expect(person.phone).toBeUndefined();
  });

  it('guarda CPF e telefone como value objects', () => {
    const person = Person.create(
      { ...base, cpf: Cpf.create('529.982.247-25'), phone: Phone.create('(11) 98765-4321') },
      NOW,
    );

    expect(person.cpf?.last4).toBe('4725');
    expect(person.phone?.value).toBe('+5511987654321');
  });

  it.each(['', ' ', 'A', 'x'.repeat(121)])('rejeita nome %j', (fullName) => {
    expect(() => Person.create({ ...base, fullName }, NOW)).toThrow('fullName is invalid');
  });

  it('rejeita data de nascimento no futuro', () => {
    expect(() => Person.create({ ...base, birthDate: new Date('2026-09-26') }, NOW)).toThrow(
      'birthDate is invalid',
    );
  });

  it('rejeita data de nascimento anterior a 1900', () => {
    expect(() => Person.create({ ...base, birthDate: new Date('1899-12-31') }, NOW)).toThrow(
      'birthDate is invalid',
    );
  });

  it('permite renomear respeitando a invariante', () => {
    const person = Person.create(base, NOW);
    person.rename('  Maria Silva  ');

    expect(person.fullName).toBe('Maria Silva');
    expect(() => person.rename('A')).toThrow('fullName is invalid');
  });
  it('restaurada do banco traz apenas os últimos dígitos do CPF', () => {
    const person = Person.restore('person-1', {
      tenantId: 'tenant-1',
      fullName: 'Maria da Silva',
      cpfLast4: '4725',
    });

    expect(person.cpf).toBeUndefined();
    expect(person.cpfLast4).toBe('4725');
  });

  it('deriva cpfLast4 do CPF completo na criação', () => {
    const person = Person.create({ ...base, cpf: Cpf.create('529.982.247-25') }, NOW);

    expect(person.cpfLast4).toBe('4725');
  });
});
