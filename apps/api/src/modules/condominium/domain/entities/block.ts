import { randomUUID } from 'node:crypto';
import { Entity } from '../../../../shared/domain/entity';
import { InvalidValueError } from '../../../../shared/domain/domain-error';

const MIN_NAME_LENGTH = 1;
const MAX_NAME_LENGTH = 40;

export interface BlockProps {
  condominiumId: string;
  name: string;
}

export interface CreateBlockInput extends BlockProps {
  id?: string;
}

function assertName(value: string): string {
  const normalized = value.trim().replace(/\s+/g, ' ');
  if (normalized.length < MIN_NAME_LENGTH || normalized.length > MAX_NAME_LENGTH) {
    throw new InvalidValueError('name', 'tamanho fora do permitido');
  }
  return normalized;
}

// Bloco é opcional para o condomínio, mas quando existe um, toda unidade fica em algum (ADR-0029).
export class Block extends Entity {
  private constructor(
    id: string,
    private props: BlockProps,
  ) {
    super(id);
  }

  static create(input: CreateBlockInput): Block {
    return new Block(input.id ?? randomUUID(), {
      condominiumId: input.condominiumId,
      name: assertName(input.name),
    });
  }

  static restore(id: string, props: BlockProps): Block {
    return new Block(id, props);
  }

  rename(name: string): void {
    this.props = { ...this.props, name: assertName(name) };
  }

  get condominiumId(): string {
    return this.props.condominiumId;
  }

  get name(): string {
    return this.props.name;
  }
}
