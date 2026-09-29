import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { Cnpj } from '../../../../shared/domain/value-objects/cnpj';
import { Email } from '../../../../shared/domain/value-objects/email';
import { Phone } from '../../../../shared/domain/value-objects/phone';
import { Address } from '../value-objects/address';
import { Condominium, CondominiumStatus } from './condominium';

const address = Address.create({
  street: 'Rua das Palmeiras',
  number: '1000',
  district: 'Centro',
  city: 'São Paulo',
  state: 'SP',
  zipCode: '01311000',
});

function create(overrides: Partial<Parameters<typeof Condominium.create>[0]> = {}): Condominium {
  return Condominium.create({
    tenantId: 'tenant-1',
    name: 'Residencial Boa Vista',
    legalName: 'Condomínio Residencial Boa Vista LTDA',
    document: Cnpj.create('11222333000181'),
    address,
    ...overrides,
  });
}

describe('Condominium', () => {
  it('nasce ativo, sem settings e com nome normalizado', () => {
    const condominium = create({ name: '  Residencial   Boa Vista ' });

    expect(condominium.status).toBe(CondominiumStatus.Active);
    expect(condominium.isActive).toBe(true);
    expect(condominium.name).toBe('Residencial Boa Vista');
    expect(condominium.settings).toEqual({});
  });

  it('recusa nome e razão social fora do tamanho', () => {
    expect(() => create({ name: 'A' })).toThrow(InvalidValueError);
    expect(() => create({ legalName: 'B'.repeat(121) })).toThrow(InvalidValueError);
  });

  it('troca nome, endereço e contato', () => {
    const condominium = create();
    const other = Address.create({
      street: 'Avenida Central',
      number: '20',
      district: 'Jardim',
      city: 'Campinas',
      state: 'SP',
      zipCode: '13010000',
    });

    condominium.rename('Residencial Novo');
    condominium.changeAddress(other);
    condominium.changeContact({
      phone: Phone.create('(11) 98765-4321'),
      email: Email.create('contato@novo.com.br'),
    });

    expect(condominium.name).toBe('Residencial Novo');
    expect(condominium.address.city).toBe('Campinas');
    expect(condominium.phone?.value).toBe('+5511987654321');
    expect(condominium.email?.value).toBe('contato@novo.com.br');
  });

  it('suspende e reativa', () => {
    const condominium = create();

    condominium.suspend();
    expect(condominium.isActive).toBe(false);

    condominium.reactivate();
    expect(condominium.status).toBe(CondominiumStatus.Active);
  });

  it('entrega settings como cópia, não como referência interna', () => {
    const condominium = create();
    const settings = condominium.settings;
    settings.qualquerChave = 'valor';

    expect(condominium.settings).toEqual({});
  });
});
