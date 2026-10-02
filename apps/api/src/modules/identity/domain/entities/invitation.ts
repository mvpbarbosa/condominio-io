import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { InvitationExpiredError, InvitationInvalidError } from '../errors';
import { InvitationAccepted } from '../events/invitation-accepted.event';
import { InvitationSent } from '../events/invitation-sent.event';

export enum InvitationStatus {
  Pending = 'PENDING',
  Accepted = 'ACCEPTED',
  Expired = 'EXPIRED',
  Cancelled = 'CANCELLED',
}

export enum InvitationChannel {
  Email = 'email',
  Phone = 'phone',
}

export interface InvitationProps {
  tenantId: string;
  condominiumId: string;
  personId: string;
  channel: InvitationChannel;
  destination: string;
  tokenHash: string;
  status: InvitationStatus;
  context: string;
  // Papel concedido no aceite; ausente concede o papel morador.
  roleId?: string;
  expiresAt: Date;
  createdAt: Date;
  usedAt?: Date;
}

export interface IssueInvitationInput {
  id?: string;
  tenantId: string;
  condominiumId: string;
  personId: string;
  channel: InvitationChannel;
  destination: string;
  tokenHash: string;
  context: string;
  roleId?: string;
  expiresAt: Date;
  now?: Date;
}

// Convite não equivale a conta ativa (RN-015): ele tem estado próprio e validade (RN-017).
export class Invitation extends AggregateRoot {
  private constructor(
    id: string,
    private props: InvitationProps,
  ) {
    super(id);
  }

  static issue(input: IssueInvitationInput): Invitation {
    const now = input.now ?? new Date();
    if (input.expiresAt.getTime() <= now.getTime()) {
      throw new InvalidValueError('expiresAt', 'validade precisa estar no futuro');
    }
    if (input.destination.trim().length === 0) {
      throw new InvalidValueError('destination', 'destino obrigatório');
    }

    const invitation = new Invitation(input.id ?? randomUUID(), {
      tenantId: input.tenantId,
      condominiumId: input.condominiumId,
      personId: input.personId,
      channel: input.channel,
      destination: input.destination.trim(),
      tokenHash: input.tokenHash,
      status: InvitationStatus.Pending,
      context: input.context,
      roleId: input.roleId,
      expiresAt: input.expiresAt,
      createdAt: now,
    });
    invitation.record(new InvitationSent(invitation.id, input.condominiumId, input.personId, now));
    return invitation;
  }

  static restore(id: string, props: InvitationProps): Invitation {
    return new Invitation(id, props);
  }

  isUsable(now: Date): boolean {
    return this.props.status === InvitationStatus.Pending && this.props.expiresAt > now;
  }

  accept(now: Date): void {
    if (this.props.status !== InvitationStatus.Pending) {
      throw new InvitationInvalidError();
    }
    if (this.props.expiresAt <= now) {
      throw new InvitationExpiredError();
    }

    this.props = { ...this.props, status: InvitationStatus.Accepted, usedAt: now };
    this.record(
      new InvitationAccepted(this.id, this.props.condominiumId, this.props.personId, now),
    );
  }

  cancel(): void {
    if (this.props.status !== InvitationStatus.Pending) {
      throw new InvitationInvalidError();
    }
    this.props = { ...this.props, status: InvitationStatus.Cancelled };
  }

  expire(): void {
    if (this.props.status !== InvitationStatus.Pending) return;
    this.props = { ...this.props, status: InvitationStatus.Expired };
  }

  get tenantId(): string {
    return this.props.tenantId;
  }

  get condominiumId(): string {
    return this.props.condominiumId;
  }

  get personId(): string {
    return this.props.personId;
  }

  get channel(): InvitationChannel {
    return this.props.channel;
  }

  get destination(): string {
    return this.props.destination;
  }

  get tokenHash(): string {
    return this.props.tokenHash;
  }

  get status(): InvitationStatus {
    return this.props.status;
  }

  get context(): string {
    return this.props.context;
  }

  get roleId(): string | undefined {
    return this.props.roleId;
  }

  get expiresAt(): Date {
    return this.props.expiresAt;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get usedAt(): Date | undefined {
    return this.props.usedAt;
  }
}
