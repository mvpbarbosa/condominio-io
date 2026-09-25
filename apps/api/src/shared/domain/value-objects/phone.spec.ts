import { describe, expect, it } from 'vitest';
import { Phone } from './phone';

describe('Phone', () => {
  it.each([
    ['(11) 98765-4321', '+5511987654321'],
    ['11 3456-7890', '+551134567890'],
    ['+55 11 98765-4321', '+5511987654321'],
    ['+1 415 555 2671', '+14155552671'],
  ])('normaliza %j para E.164', (input, expected) => {
    expect(Phone.create(input).value).toBe(expected);
  });

  it('expõe apenas os últimos dígitos para exibição parcial', () => {
    expect(Phone.create('(11) 98765-4321').last4).toBe('4321');
  });

  it.each(['', '123', 'telefone', '+0 11 98765-4321', '9876-5432'])('rejeita %j', (input) => {
    expect(() => Phone.create(input)).toThrow('phone is invalid');
  });
});
