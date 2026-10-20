import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { MaskedInput } from '@/components/ui/masked-input';
import {
  caretAfterMask,
  isValidCnpj,
  isValidCpf,
  isValidPlate,
  type Mask,
  maskCep,
  maskCnpj,
  maskCpf,
  maskInteger,
  maskMoney,
  maskPhone,
  maskPlate,
  maskUf,
  moneyFromApi,
  moneyToApi,
} from '@/lib/masks';

describe('máscaras', () => {
  it('formata CPF, CNPJ e CEP enquanto digita e ignora o que não é número', () => {
    expect(maskCpf('390')).toBe('390');
    expect(maskCpf('3905')).toBe('390.5');
    expect(maskCpf('390.533.447-05')).toBe('390.533.447-05');
    expect(maskCpf('39053344705999')).toBe('390.533.447-05');
    expect(maskCnpj('11222333000181')).toBe('11.222.333/0001-81');
    expect(maskCep('01311000')).toBe('01311-000');
    expect(maskCep('01311-000')).toBe('01311-000');
  });

  it('telefone segue o fixo até o 11º dígito e perde o +55 colado', () => {
    expect(maskPhone('1134567890')).toBe('(11) 3456-7890');
    expect(maskPhone('11912345678')).toBe('(11) 91234-5678');
    expect(maskPhone('+55 11 91234-5678')).toBe('(11) 91234-5678');
    expect(maskPhone('(11) 9')).toBe('(11) 9');
  });

  it('UF e placa ficam em maiúsculas e só aceitam o que cabe em cada posição', () => {
    expect(maskUf('sp1')).toBe('SP');
    expect(maskPlate('abc-1d23')).toBe('ABC1D23');
    expect(maskPlate('abc1234')).toBe('ABC1234');
    expect(maskPlate('1abc')).toBe('ABC');
    expect(maskPlate('ABCD123')).toBe('ABC123');
  });

  it('inteiro sem zero à esquerda e com limite de dígitos', () => {
    expect(maskInteger(5)('007')).toBe('7');
    expect(maskInteger(5)('0')).toBe('0');
    expect(maskInteger(5)('12a3456')).toBe('12345');
  });

  it('valor em reais preenche pela direita, como em app de banco', () => {
    expect(maskMoney('')).toBe('');
    expect(maskMoney('0')).toBe('0,00');
    expect(maskMoney('5')).toBe('0,05');
    expect(maskMoney('14990')).toBe('149,90');
    expect(maskMoney('150,00')).toBe('150,00');
    expect(maskMoney('1.500,005')).toBe('15.000,05');
    expect(maskMoney('123456789012')).toBe('12.345.678,90');
  });
});

describe('valor em reais e a API', () => {
  it('vai como texto decimal com ponto e recusa o que a máscara não escreveria', () => {
    expect(moneyToApi('149,90')).toBe('149.90');
    expect(moneyToApi(' 99 ')).toBe('99');
    expect(moneyToApi('1.234,56')).toBe('1234.56');
    expect(moneyToApi('12,345')).toBeUndefined();
    expect(moneyToApi('abc')).toBeUndefined();
    expect(moneyToApi('123.456.789,00')).toBeUndefined();
  });

  it('volta da API já no formato da máscara', () => {
    expect(moneyFromApi('150.00')).toBe('150,00');
    expect(moneyFromApi('1500')).toBe('1.500,00');
    expect(moneyFromApi(undefined)).toBe('');
  });
});

describe('validação antes do envio', () => {
  it('CPF e CNPJ conferem os dígitos verificadores como a API', () => {
    expect(isValidCpf('390.533.447-05')).toBe(true);
    expect(isValidCpf('390.533.447-06')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
    expect(isValidCnpj('11.222.333/0001-80')).toBe(false);
    expect(isValidCnpj('00.000.000/0000-00')).toBe(false);
  });

  it('placa precisa estar completa num dos dois formatos', () => {
    expect(isValidPlate('ABC1D23')).toBe(true);
    expect(isValidPlate('ABC1234')).toBe(true);
    expect(isValidPlate('ABC12')).toBe(false);
  });
});

describe('cursor depois da máscara', () => {
  it('fica logo após o mesmo número de dígitos que havia antes dele', () => {
    expect(caretAfterMask('390.533.447-05', 3)).toBe(3);
    expect(caretAfterMask('390.533.447-05', 4)).toBe(5);
    expect(caretAfterMask('390.533.447-05', 11)).toBe(14);
  });
});

function Controlled({ mask }: { mask: Mask }) {
  const [value, setValue] = useState('');
  return <MaskedInput aria-label="Campo" mask={mask} value={value} onValueChange={setValue} />;
}

describe('MaskedInput', () => {
  it('mostra o valor formatado enquanto a pessoa digita', async () => {
    const user = userEvent.setup();
    render(<Controlled mask={maskCpf} />);

    await user.type(screen.getByLabelText('Campo'), '39053344705');

    expect(screen.getByLabelText('Campo')).toHaveValue('390.533.447-05');
  });

  it('quem corrige no meio do campo não é jogado para o fim', async () => {
    const user = userEvent.setup();
    render(<Controlled mask={maskCpf} />);
    const input = screen.getByLabelText<HTMLInputElement>('Campo');
    await user.type(input, '39053344705');

    await user.type(input, '{Backspace}', { initialSelectionStart: 5, initialSelectionEnd: 5 });

    expect(input).toHaveValue('390.334.470-5');
    expect(input.selectionStart).toBe(3);
  });
});
