import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { Address, type AddressProps } from './address';

const base: AddressProps = {
  street: 'Rua das Palmeiras',
  number: '1000',
  district: 'Centro',
  city: 'São Paulo',
  state: 'sp',
  zipCode: '01311-000',
};

describe('Address', () => {
  it('normaliza UF, CEP e espaços', () => {
    const address = Address.create({ ...base, street: '  Rua   das Palmeiras ' });

    expect(address.state).toBe('SP');
    expect(address.zipCode).toBe('01311000');
    expect(address.formattedZipCode).toBe('01311-000');
    expect(address.street).toBe('Rua das Palmeiras');
  });

  it('recusa UF inexistente', () => {
    expect(() => Address.create({ ...base, state: 'XX' })).toThrow(InvalidValueError);
  });

  it('recusa CEP com menos de 8 dígitos', () => {
    expect(() => Address.create({ ...base, zipCode: '1311000' })).toThrow(InvalidValueError);
  });

  it('recusa campo obrigatório vazio', () => {
    expect(() => Address.create({ ...base, city: '   ' })).toThrow(InvalidValueError);
  });

  it('mantém complemento opcional fora do json quando ausente', () => {
    expect(Address.create(base).toJSON().complement).toBeUndefined();
    expect(Address.create({ ...base, complement: 'Portaria A' }).complement).toBe('Portaria A');
  });
});
