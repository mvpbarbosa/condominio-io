import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import type { Cnpj } from '../../../../shared/domain/value-objects/cnpj';
import type { Email } from '../../../../shared/domain/value-objects/email';
import type { Phone } from '../../../../shared/domain/value-objects/phone';
import { TimeZone } from '../../../../shared/domain/value-objects/time-zone';
import type { Address } from '../value-objects/address';

export enum CondominiumStatus {
  Active = 'ACTIVE',
  Suspended = 'SUSPENDED',
}

const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 120;

export interface CondominiumProps {
  tenantId: string;
  name: string;
  legalName: string;
  document: Cnpj;
  address: Address;
  status: CondominiumStatus;
  timezone: TimeZone;
  phone?: Phone;
  email?: Email;
  // Configuração por condomínio ainda não tem chave definida: as regras de reserva vivem em Space.
  // Fica opaca até a primeira chave existir de fato (ADR-0011).
  settings: Record<string, unknown>;
}

export interface CreateCondominiumInput {
  id?: string;
  tenantId: string;
  name: string;
  legalName: string;
  document: Cnpj;
  address: Address;
  timezone?: TimeZone;
  phone?: Phone;
  email?: Email;
}

function assertName(field: string, value: string): string {
  const normalized = value.trim().replace(/\s+/g, ' ');
  if (normalized.length < MIN_NAME_LENGTH || normalized.length > MAX_NAME_LENGTH) {
    throw new InvalidValueError(field, 'tamanho fora do permitido');
  }
  return normalized;
}

// Raiz do contexto operacional: Block, Unit, Space e papéis só existem dentro de um condomínio.
export class Condominium extends AggregateRoot {
  private constructor(
    id: string,
    private props: CondominiumProps,
  ) {
    super(id);
  }

  static create(input: CreateCondominiumInput): Condominium {
    return new Condominium(input.id ?? randomUUID(), {
      tenantId: input.tenantId,
      name: assertName('name', input.name),
      legalName: assertName('legalName', input.legalName),
      document: input.document,
      address: input.address,
      status: CondominiumStatus.Active,
      timezone: input.timezone ?? TimeZone.create(),
      phone: input.phone,
      email: input.email,
      settings: {},
    });
  }

  static restore(id: string, props: CondominiumProps): Condominium {
    return new Condominium(id, props);
  }

  rename(name: string): void {
    this.props = { ...this.props, name: assertName('name', name) };
  }

  changeAddress(address: Address): void {
    this.props = { ...this.props, address };
  }

  changeTimeZone(timezone: TimeZone): void {
    this.props = { ...this.props, timezone };
  }

  changeContact(contact: { phone?: Phone; email?: Email }): void {
    this.props = { ...this.props, phone: contact.phone, email: contact.email };
  }

  suspend(): void {
    this.props = { ...this.props, status: CondominiumStatus.Suspended };
  }

  reactivate(): void {
    this.props = { ...this.props, status: CondominiumStatus.Active };
  }

  get isActive(): boolean {
    return this.props.status === CondominiumStatus.Active;
  }

  get tenantId(): string {
    return this.props.tenantId;
  }

  get name(): string {
    return this.props.name;
  }

  get legalName(): string {
    return this.props.legalName;
  }

  get document(): Cnpj {
    return this.props.document;
  }

  get address(): Address {
    return this.props.address;
  }

  get status(): CondominiumStatus {
    return this.props.status;
  }

  get timezone(): TimeZone {
    return this.props.timezone;
  }

  get phone(): Phone | undefined {
    return this.props.phone;
  }

  get email(): Email | undefined {
    return this.props.email;
  }

  get settings(): Record<string, unknown> {
    return { ...this.props.settings };
  }
}
