import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import type { Cpf } from '../../../../shared/domain/value-objects/cpf';
import type { Phone } from '../../../../shared/domain/value-objects/phone';

const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 120;
const MIN_BIRTH_YEAR = 1900;

export interface PersonProps {
  tenantId: string;
  fullName: string;
  birthDate?: Date;
  phone?: Phone;
  // O CPF completo só existe no fluxo de criação ou atualização; o banco guarda hash e últimos
  // dígitos, por isso uma Person restaurada traz apenas cpfLast4 (ADR-0004).
  cpf?: Cpf;
  cpfLast4?: string;
}

export interface CreatePersonInput extends PersonProps {
  id?: string;
}

function assertName(fullName: string): string {
  const normalized = fullName.trim().replace(/\s+/g, ' ');
  if (normalized.length < MIN_NAME_LENGTH || normalized.length > MAX_NAME_LENGTH) {
    throw new InvalidValueError('fullName', 'tamanho fora do permitido');
  }
  return normalized;
}

function assertBirthDate(birthDate: Date | undefined, now: Date): Date | undefined {
  if (!birthDate) return undefined;
  if (Number.isNaN(birthDate.getTime())) {
    throw new InvalidValueError('birthDate', 'data inválida');
  }
  if (birthDate.getTime() > now.getTime() || birthDate.getUTCFullYear() < MIN_BIRTH_YEAR) {
    throw new InvalidValueError('birthDate', 'fora do intervalo aceito');
  }
  return birthDate;
}

// Identidade física, independente de ter conta de acesso (RN-006, RN-007).
export class Person extends AggregateRoot {
  private constructor(
    id: string,
    private props: PersonProps,
  ) {
    super(id);
  }

  static create(input: CreatePersonInput, now: Date = new Date()): Person {
    return new Person(input.id ?? randomUUID(), {
      tenantId: input.tenantId,
      fullName: assertName(input.fullName),
      birthDate: assertBirthDate(input.birthDate, now),
      phone: input.phone,
      cpf: input.cpf,
      cpfLast4: input.cpfLast4 ?? input.cpf?.last4,
    });
  }

  static restore(id: string, props: PersonProps): Person {
    return new Person(id, props);
  }

  rename(fullName: string): void {
    this.props = { ...this.props, fullName: assertName(fullName) };
  }

  changePhone(phone: Phone | undefined): void {
    this.props = { ...this.props, phone };
  }

  changeCpf(cpf: Cpf): void {
    this.props = { ...this.props, cpf, cpfLast4: cpf.last4 };
  }

  get tenantId(): string {
    return this.props.tenantId;
  }

  get fullName(): string {
    return this.props.fullName;
  }

  get birthDate(): Date | undefined {
    return this.props.birthDate;
  }

  get phone(): Phone | undefined {
    return this.props.phone;
  }

  get cpf(): Cpf | undefined {
    return this.props.cpf;
  }

  get cpfLast4(): string | undefined {
    return this.props.cpfLast4;
  }
}
