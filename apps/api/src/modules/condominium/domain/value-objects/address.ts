import { InvalidValueError } from '../../../../shared/domain/domain-error';

const ZIP_CODE = /^\d{8}$/;
const STATES = [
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
const MAX_LENGTH = 120;

export interface AddressProps {
  street: string;
  number: string;
  complement?: string;
  district: string;
  city: string;
  state: string;
  zipCode: string;
}

function text(field: string, value: string): string {
  const normalized = value.trim().replace(/\s+/g, ' ');
  if (normalized.length === 0 || normalized.length > MAX_LENGTH) {
    throw new InvalidValueError(field, 'tamanho fora do permitido');
  }
  return normalized;
}

// Endereço do condomínio. Vira VO porque tem invariante própria (UF válida, CEP com 8 dígitos) e
// é persistido como jsonb em uma coluna só (ADR-0011).
export class Address {
  private constructor(private readonly props: AddressProps) {}

  static create(input: AddressProps): Address {
    const state = input.state.trim().toUpperCase();
    if (!STATES.includes(state)) {
      throw new InvalidValueError('address.state', 'UF inválida');
    }

    const zipCode = input.zipCode.replace(/\D/g, '');
    if (!ZIP_CODE.test(zipCode)) {
      throw new InvalidValueError('address.zipCode', 'CEP precisa ter 8 dígitos');
    }

    return new Address({
      street: text('address.street', input.street),
      number: text('address.number', input.number),
      complement: input.complement ? text('address.complement', input.complement) : undefined,
      district: text('address.district', input.district),
      city: text('address.city', input.city),
      state,
      zipCode,
    });
  }

  get street(): string {
    return this.props.street;
  }

  get number(): string {
    return this.props.number;
  }

  get complement(): string | undefined {
    return this.props.complement;
  }

  get district(): string {
    return this.props.district;
  }

  get city(): string {
    return this.props.city;
  }

  get state(): string {
    return this.props.state;
  }

  get zipCode(): string {
    return this.props.zipCode;
  }

  get formattedZipCode(): string {
    return `${this.props.zipCode.slice(0, 5)}-${this.props.zipCode.slice(5)}`;
  }

  toJSON(): AddressProps {
    return { ...this.props };
  }
}
