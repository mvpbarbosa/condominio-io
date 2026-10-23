// Máscaras dos campos: formatam enquanto a pessoa digita e não deixam entrar caractere que o campo
// não aceita. Quem decide se o valor vale continua sendo a API; as checagens daqui só antecipam o
// erro, com as mesmas regras dos value objects da API.

export type Mask = (value: string) => string;

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

// "0" é posição de caractere no modelo; o resto é separador, escrito só quando vem caractere depois.
function fillTemplate(chars: string, template: string): string {
  let output = '';
  let index = 0;
  for (const slot of template) {
    if (index >= chars.length) break;
    if (slot === '0') {
      output += chars[index];
      index += 1;
    } else {
      output += slot;
    }
  }
  return output;
}

export const maskCpf: Mask = (value) => fillTemplate(onlyDigits(value), '000.000.000-00');

export const maskCnpj: Mask = (value) => fillTemplate(onlyDigits(value), '00.000.000/0000-00');

export const maskCep: Mask = (value) => fillTemplate(onlyDigits(value), '00000-000');

// Celular tem 11 dígitos e fixo 10; até o 11º o campo segue o modelo do fixo. Número colado com
// +55 perde o código do país, que a API põe de volta.
export const maskPhone: Mask = (value) => {
  const digits = onlyDigits(value);
  const local = value.trim().startsWith('+55') ? digits.slice(2) : digits;
  return local.length > 10
    ? fillTemplate(local, '(00) 00000-0000')
    : fillTemplate(local, '(00) 0000-0000');
};

export const maskUf: Mask = (value) =>
  value
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 2);

// Placa antiga (ABC1234) e Mercosul (ABC1D23): letras nas três primeiras posições, número na
// quarta, letra ou número na quinta e números no fim.
const PLATE_SLOTS = [/[A-Z]/, /[A-Z]/, /[A-Z]/, /\d/, /[A-Z\d]/, /\d/, /\d/];

export const maskPlate: Mask = (value) => {
  let output = '';
  for (const char of value.toUpperCase().replace(/[^A-Z\d]/g, '')) {
    const slot = PLATE_SLOTS[output.length];
    if (!slot) break;
    if (slot.test(char)) output += char;
  }
  return output;
};

export function maskInteger(maxDigits: number): Mask {
  return (value) =>
    onlyDigits(value)
      .replace(/^0+(?=\d)/, '')
      .slice(0, maxDigits);
}

// Valor em reais preenchido pela direita, como em app de banco: "14990" vira "149,90". Os dez
// dígitos são o limite da API (oito inteiros e dois decimais).
export const maskMoney: Mask = (value) => {
  const raw = onlyDigits(value);
  if (!raw) return '';
  const digits = raw.replace(/^0+/, '').slice(0, 10).padStart(3, '0');
  const integer = digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${integer},${digits.slice(-2)}`;
};

const MONEY = /^(\d{1,3}(\.\d{3})*|\d+)(,\d{1,2})?$/;
const API_DECIMAL = /^\d{1,8}(\.\d{1,2})?$/;

// "1.234,56" da tela vira "1234.56": a API recebe o valor como texto decimal com ponto, para não
// passar por ponto flutuante.
export function moneyToApi(value: string): string | undefined {
  const trimmed = value.trim();
  if (!MONEY.test(trimmed)) return undefined;
  const decimal = trimmed.replace(/\./g, '').replace(',', '.');
  return API_DECIMAL.test(decimal) ? decimal : undefined;
}

export function moneyFromApi(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const amount = Number(value);
  return Number.isFinite(amount) ? maskMoney(amount.toFixed(2)) : '';
}

function checkDigit(digits: string, weights: number[]): number {
  const sum = weights.reduce((total, weight, index) => total + Number(digits[index]) * weight, 0);
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

const CPF_FIRST = [10, 9, 8, 7, 6, 5, 4, 3, 2];
const CPF_SECOND = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
const CNPJ_FIRST = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const CNPJ_SECOND = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

export function isValidCpf(value: string): boolean {
  const digits = onlyDigits(value);
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  return (
    checkDigit(digits, CPF_FIRST) === Number(digits[9]) &&
    checkDigit(digits, CPF_SECOND) === Number(digits[10])
  );
}

export function isValidCnpj(value: string): boolean {
  const digits = onlyDigits(value);
  if (!/^\d{14}$/.test(digits) || /^(\d)\1{13}$/.test(digits)) return false;
  return (
    checkDigit(digits, CNPJ_FIRST) === Number(digits[12]) &&
    checkDigit(digits, CNPJ_SECOND) === Number(digits[13])
  );
}

export function isValidPhone(value: string): boolean {
  const length = onlyDigits(value).length;
  return length === 10 || length === 11;
}

export function isValidCep(value: string): boolean {
  return onlyDigits(value).length === 8;
}

export function isValidPlate(value: string): boolean {
  return /^[A-Z]{3}\d[A-Z\d]\d{2}$/.test(value);
}

export const UFS = [
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
];

// Onde o cursor fica depois da máscara: logo após o mesmo número de letras e dígitos que havia
// antes dele, para quem corrige no meio do campo não ser jogado para o fim.
export function caretAfterMask(masked: string, significantBefore: number): number {
  let seen = 0;
  for (let index = 0; index < masked.length; index += 1) {
    if (seen === significantBefore) return index;
    if (/[A-Za-z\d]/.test(masked[index])) seen += 1;
  }
  return masked.length;
}

export function significantCount(value: string): number {
  return value.replace(/[^A-Za-z\d]/g, '').length;
}
