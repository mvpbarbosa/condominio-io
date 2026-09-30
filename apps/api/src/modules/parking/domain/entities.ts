import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../shared/domain/aggregate-root';
import { InvalidValueError } from '../../../shared/domain/domain-error';
import { LicensePlate } from '../../../shared/domain/value-objects/license-plate';
import { ParkingSpaceChanged, type ParkingSpaceSnapshot, VehicleChanged } from './parking.events';

const MAX_IDENTIFIER_LENGTH = 20;
const MAX_DESCRIPTION_LENGTH = 40;

// Identificador em maiúsculas, como o da unidade: "g-01" e "G-01" são a mesma vaga.
function normalizeIdentifier(identifier: string): string {
  const normalized = identifier.trim().replace(/\s+/g, ' ').toUpperCase();
  if (normalized.length === 0 || normalized.length > MAX_IDENTIFIER_LENGTH) {
    throw new InvalidValueError('identifier', 'tamanho fora do permitido');
  }
  return normalized;
}

function optionalText(field: string, value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > MAX_DESCRIPTION_LENGTH) {
    throw new InvalidValueError(field, 'tamanho fora do permitido');
  }
  return trimmed;
}

export interface ParkingSpaceProps {
  condominiumId: string;
  identifier: string;
  unitId?: string;
  createdAt: Date;
}

// Vaga pertence ao condomínio e pode estar ligada a uma unidade (RN-026).
export class ParkingSpace extends AggregateRoot {
  private constructor(
    id: string,
    private props: ParkingSpaceProps,
  ) {
    super(id);
  }

  static create(input: {
    id?: string;
    condominiumId: string;
    identifier: string;
    unitId?: string;
    now: Date;
  }): ParkingSpace {
    const space = new ParkingSpace(input.id ?? randomUUID(), {
      condominiumId: input.condominiumId,
      identifier: normalizeIdentifier(input.identifier),
      unitId: input.unitId,
      createdAt: input.now,
    });
    space.record(
      new ParkingSpaceChanged(
        'parking.space.created',
        space.id,
        input.condominiumId,
        undefined,
        space.snapshot(),
        input.now,
      ),
    );
    return space;
  }

  static restore(id: string, props: ParkingSpaceProps): ParkingSpace {
    return new ParkingSpace(id, props);
  }

  // Sem unidade, a vaga volta a ser do condomínio.
  assign(unitId: string | undefined, now: Date): void {
    if (unitId === this.props.unitId) return;
    const before = this.snapshot();
    this.props = { ...this.props, unitId };
    this.record(
      new ParkingSpaceChanged(
        'parking.space.assigned',
        this.id,
        this.props.condominiumId,
        before,
        this.snapshot(),
        now,
      ),
    );
  }

  private snapshot(): ParkingSpaceSnapshot {
    return { identifier: this.props.identifier, unitId: this.props.unitId ?? null };
  }

  get condominiumId(): string {
    return this.props.condominiumId;
  }

  get identifier(): string {
    return this.props.identifier;
  }

  get unitId(): string | undefined {
    return this.props.unitId;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }
}

export interface VehicleProps {
  unitId: string;
  plate: LicensePlate;
  model?: string;
  color?: string;
  createdAt: Date;
}

// Veículo do morador, preso à unidade. Sem limite fixo por unidade (RN-028).
export class Vehicle extends AggregateRoot {
  private constructor(
    id: string,
    private readonly props: VehicleProps,
  ) {
    super(id);
  }

  static register(input: {
    id?: string;
    unitId: string;
    plate: string;
    model?: string;
    color?: string;
    now: Date;
  }): Vehicle {
    const vehicle = new Vehicle(input.id ?? randomUUID(), {
      unitId: input.unitId,
      plate: LicensePlate.create(input.plate),
      model: optionalText('model', input.model),
      color: optionalText('color', input.color),
      createdAt: input.now,
    });
    vehicle.record(
      new VehicleChanged(
        'parking.vehicle.registered',
        vehicle.id,
        input.unitId,
        vehicle.props.plate.value,
        input.now,
      ),
    );
    return vehicle;
  }

  static restore(id: string, props: VehicleProps): Vehicle {
    return new Vehicle(id, props);
  }

  // Veículo vendido ou trocado sai do cadastro; a trilha de auditoria guarda que ele existiu.
  remove(now: Date): void {
    this.record(
      new VehicleChanged(
        'parking.vehicle.removed',
        this.id,
        this.props.unitId,
        this.props.plate.value,
        now,
      ),
    );
  }

  get unitId(): string {
    return this.props.unitId;
  }

  get plate(): LicensePlate {
    return this.props.plate;
  }

  get model(): string | undefined {
    return this.props.model;
  }

  get color(): string | undefined {
    return this.props.color;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }
}
