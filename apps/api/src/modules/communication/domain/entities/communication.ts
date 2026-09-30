import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { CommunicationAlreadyPublishedError } from '../errors';
import { CommunicationPublished } from '../events/communication-published.event';

// RN-055: o público pode ser o condomínio inteiro, blocos, unidades ou usuários específicos.
export enum AudienceScope {
  Condominium = 'CONDOMINIUM',
  Block = 'BLOCK',
  Unit = 'UNIT',
  Users = 'USERS',
}

export interface Audience {
  scope: AudienceScope;
  targetId?: string;
}

export interface CommunicationProps {
  condominiumId: string;
  title: string;
  body: string;
  audiences: Audience[];
  createdBy: string;
  createdAt: Date;
  publishedAt?: Date;
}

export interface DraftCommunicationInput {
  id?: string;
  condominiumId: string;
  title: string;
  body: string;
  audiences: Audience[];
  createdBy: string;
  now?: Date;
}

const MAX_AUDIENCES = 200;

function text(field: string, value: string, min: number, max: number): string {
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new InvalidValueError(field, 'tamanho fora do permitido');
  }
  return normalized;
}

// Público vazio não alcança ninguém, e condomínio inteiro já inclui todos os outros recortes.
function normalizeAudiences(audiences: Audience[]): Audience[] {
  if (audiences.length === 0 || audiences.length > MAX_AUDIENCES) {
    throw new InvalidValueError('audiences', 'informe de 1 a 200 destinos');
  }
  if (audiences.some((audience) => audience.scope === AudienceScope.Condominium)) {
    return [{ scope: AudienceScope.Condominium }];
  }

  const unique = new Map<string, Audience>();
  for (const audience of audiences) {
    if (!audience.targetId) {
      throw new InvalidValueError(
        'audiences.targetId',
        'obrigatório para bloco, unidade e usuário',
      );
    }
    unique.set(`${audience.scope}:${audience.targetId}`, {
      scope: audience.scope,
      targetId: audience.targetId,
    });
  }
  return [...unique.values()];
}

export class Communication extends AggregateRoot {
  private constructor(
    id: string,
    private props: CommunicationProps,
  ) {
    super(id);
  }

  static draft(input: DraftCommunicationInput): Communication {
    return new Communication(input.id ?? randomUUID(), {
      condominiumId: input.condominiumId,
      title: text('title', input.title, 3, 120),
      body: text('body', input.body, 1, 5000),
      audiences: normalizeAudiences(input.audiences),
      createdBy: input.createdBy,
      createdAt: input.now ?? new Date(),
    });
  }

  static restore(id: string, props: CommunicationProps): Communication {
    return new Communication(id, props);
  }

  edit(changes: { title?: string; body?: string; audiences?: Audience[] }): void {
    this.assertDraft();
    this.props = {
      ...this.props,
      title: changes.title === undefined ? this.props.title : text('title', changes.title, 3, 120),
      body: changes.body === undefined ? this.props.body : text('body', changes.body, 1, 5000),
      audiences:
        changes.audiences === undefined
          ? this.props.audiences
          : normalizeAudiences(changes.audiences),
    };
  }

  publish(now: Date): void {
    this.assertDraft();
    this.props = { ...this.props, publishedAt: now };
    this.record(new CommunicationPublished(this.id, this.props.condominiumId, now));
  }

  private assertDraft(): void {
    if (this.props.publishedAt) {
      throw new CommunicationAlreadyPublishedError();
    }
  }

  get isPublished(): boolean {
    return this.props.publishedAt !== undefined;
  }

  get condominiumId(): string {
    return this.props.condominiumId;
  }

  get title(): string {
    return this.props.title;
  }

  get body(): string {
    return this.props.body;
  }

  get audiences(): readonly Audience[] {
    return this.props.audiences;
  }

  get createdBy(): string {
    return this.props.createdBy;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get publishedAt(): Date | undefined {
    return this.props.publishedAt;
  }
}
