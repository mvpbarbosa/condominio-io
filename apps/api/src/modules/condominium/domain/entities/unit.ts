import { randomUUID } from 'node:crypto';
import { Entity } from '../../../../shared/domain/entity';
import { InvalidValueError } from '../../../../shared/domain/domain-error';

export enum UnitType {
  Apartment = 'APARTMENT',
}

export enum UnitStatus {
  Active = 'ACTIVE',
  Inactive = 'INACTIVE',
}

const MAX_IDENTIFIER_LENGTH = 20;

export interface UnitProps {
  condominiumId: string;
  blockId?: string;
  identifier: string;
  type: UnitType;
  status: UnitStatus;
}

export interface CreateUnitInput {
  id?: string;
  condominiumId: string;
  blockId?: string;
  identifier: string;
  type?: UnitType;
}

export function normalizeUnitIdentifier(value: string): string {
  const normalized = value.trim().replace(/\s+/g, ' ').toUpperCase();
  if (normalized.length === 0 || normalized.length > MAX_IDENTIFIER_LENGTH) {
    throw new InvalidValueError('identifier', 'tamanho fora do permitido');
  }
  return normalized;
}

// Unidade é a âncora de morador, veículo, vaga e reserva.
export class Unit extends Entity {
  private constructor(
    id: string,
    private props: UnitProps,
  ) {
    super(id);
  }

  static create(input: CreateUnitInput): Unit {
    return new Unit(input.id ?? randomUUID(), {
      condominiumId: input.condominiumId,
      blockId: input.blockId,
      identifier: normalizeUnitIdentifier(input.identifier),
      type: input.type ?? UnitType.Apartment,
      status: UnitStatus.Active,
    });
  }

  static restore(id: string, props: UnitProps): Unit {
    return new Unit(id, props);
  }

  deactivate(): void {
    this.props = { ...this.props, status: UnitStatus.Inactive };
  }

  reactivate(): void {
    this.props = { ...this.props, status: UnitStatus.Active };
  }

  moveTo(blockId: string): void {
    this.props = { ...this.props, blockId };
  }

  get isActive(): boolean {
    return this.props.status === UnitStatus.Active;
  }

  get condominiumId(): string {
    return this.props.condominiumId;
  }

  get blockId(): string | undefined {
    return this.props.blockId;
  }

  get identifier(): string {
    return this.props.identifier;
  }

  get type(): UnitType {
    return this.props.type;
  }

  get status(): UnitStatus {
    return this.props.status;
  }
}
