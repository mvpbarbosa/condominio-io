import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';
import type { Email } from '../../../../shared/domain/value-objects/email';
import { UserBlockedError, UserNotActiveError } from '../errors';
import { PasswordChanged } from '../events/password-changed.event';

export enum UserStatus {
  Active = 'ACTIVE',
  Invited = 'INVITED',
  Blocked = 'BLOCKED',
}

export interface UserProps {
  tenantId: string;
  personId: string;
  email: Email;
  status: UserStatus;
  passwordHash?: string;
  lastLoginAt?: Date;
}

export interface InviteUserInput {
  id?: string;
  tenantId: string;
  personId: string;
  email: Email;
}

// Acesso ao sistema, sempre ligado a uma Person (RN-006). Nasce INVITED e vira ACTIVE quando o
// convidado define a senha (RN-015, RN-016).
export class User extends AggregateRoot {
  private constructor(
    id: string,
    private props: UserProps,
  ) {
    super(id);
  }

  static invite(input: InviteUserInput): User {
    return new User(input.id ?? randomUUID(), {
      tenantId: input.tenantId,
      personId: input.personId,
      email: input.email,
      status: UserStatus.Invited,
    });
  }

  static restore(id: string, props: UserProps): User {
    return new User(id, props);
  }

  activate(passwordHash: string): void {
    if (this.props.status === UserStatus.Blocked) {
      throw new UserBlockedError();
    }
    this.props = { ...this.props, status: UserStatus.Active, passwordHash };
  }

  block(): void {
    this.props = { ...this.props, status: UserStatus.Blocked };
  }

  // Só quem já ativou o acesso troca a senha; convidado define a primeira pelo convite (RN-016).
  changePassword(passwordHash: string, at: Date): void {
    if (!this.canAuthenticate) {
      throw new UserNotActiveError();
    }
    this.props = { ...this.props, passwordHash };
    this.record(new PasswordChanged(this.id, this.props.tenantId, at));
  }

  recordLogin(at: Date): void {
    if (this.props.status !== UserStatus.Active) {
      throw new UserNotActiveError();
    }
    this.props = { ...this.props, lastLoginAt: at };
  }

  get canAuthenticate(): boolean {
    return this.props.status === UserStatus.Active && this.props.passwordHash !== undefined;
  }

  get tenantId(): string {
    return this.props.tenantId;
  }

  get personId(): string {
    return this.props.personId;
  }

  get email(): Email {
    return this.props.email;
  }

  get status(): UserStatus {
    return this.props.status;
  }

  get passwordHash(): string | undefined {
    return this.props.passwordHash;
  }

  get lastLoginAt(): Date | undefined {
    return this.props.lastLoginAt;
  }

  // O hash de senha nunca sai em serialização (docs/06).
  toJSON(): Record<string, unknown> {
    return {
      id: this.id,
      tenantId: this.props.tenantId,
      personId: this.props.personId,
      email: this.props.email.value,
      status: this.props.status,
    };
  }
}
