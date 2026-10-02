import { randomUUID } from 'node:crypto';
import { Entity } from '../../../../shared/domain/entity';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { PersonUnitAlreadyEndedError } from '../errors';

export enum RelationType {
  Owner = 'OWNER',
  Resident = 'RESIDENT',
  Tenant = 'TENANT',
  Dependent = 'DEPENDENT',
}

// Quem mora na unidade: inquilino e dependente também ocupam, proprietário pode ter várias
// unidades sem morar em nenhuma (RN-008).
export const OCCUPANCY_RELATIONS: RelationType[] = [
  RelationType.Resident,
  RelationType.Tenant,
  RelationType.Dependent,
];

export interface PersonUnitProps {
  personId: string;
  unitId: string;
  relationType: RelationType;
  startDate: Date;
  endDate?: Date;
  createdAt: Date;
}

export interface LinkPersonUnitInput {
  id?: string;
  personId: string;
  unitId: string;
  relationType: RelationType;
  startDate: Date;
  now?: Date;
}

function atMidnight(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

// Vínculo entre pessoa e unidade. O histórico nunca é apagado: encerrar é preencher endDate.
export class PersonUnit extends Entity {
  private constructor(
    id: string,
    private props: PersonUnitProps,
  ) {
    super(id);
  }

  static link(input: LinkPersonUnitInput): PersonUnit {
    const startDate = atMidnight(input.startDate);
    if (Number.isNaN(startDate.getTime())) {
      throw new InvalidValueError('startDate', 'data inválida');
    }

    return new PersonUnit(input.id ?? randomUUID(), {
      personId: input.personId,
      unitId: input.unitId,
      relationType: input.relationType,
      startDate,
      createdAt: input.now ?? new Date(),
    });
  }

  static restore(id: string, props: PersonUnitProps): PersonUnit {
    return new PersonUnit(id, props);
  }

  end(endDate: Date): void {
    if (this.props.endDate) {
      throw new PersonUnitAlreadyEndedError();
    }
    const normalized = atMidnight(endDate);
    if (normalized < this.props.startDate) {
      throw new InvalidValueError('endDate', 'não pode ser anterior ao início');
    }
    this.props = { ...this.props, endDate: normalized };
  }

  isActiveOn(date: Date): boolean {
    const reference = atMidnight(date);
    if (this.props.startDate > reference) return false;
    return this.props.endDate === undefined || this.props.endDate > reference;
  }

  get isOccupancy(): boolean {
    return OCCUPANCY_RELATIONS.includes(this.props.relationType);
  }

  get personId(): string {
    return this.props.personId;
  }

  get unitId(): string {
    return this.props.unitId;
  }

  get relationType(): RelationType {
    return this.props.relationType;
  }

  get startDate(): Date {
    return this.props.startDate;
  }

  get endDate(): Date | undefined {
    return this.props.endDate;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }
}
