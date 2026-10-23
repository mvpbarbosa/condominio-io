import { randomUUID } from 'node:crypto';
import { PasswordResetInvalidError } from '../errors';

export interface PasswordResetProps {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  usedAt?: Date;
}

export interface IssuePasswordResetInput {
  id?: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
}

// Pedido de recuperação de acesso por email (ADR-0028): o link leva o token, e aqui fica só o
// hash. Vale uma vez, até vencer; usado, ele não volta a valer.
export class PasswordReset {
  private constructor(
    readonly id: string,
    private props: PasswordResetProps,
  ) {}

  static issue(input: IssuePasswordResetInput): PasswordReset {
    return new PasswordReset(input.id ?? randomUUID(), {
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      createdAt: input.createdAt,
    });
  }

  static restore(id: string, props: PasswordResetProps): PasswordReset {
    return new PasswordReset(id, props);
  }

  isUsableAt(now: Date): boolean {
    return this.props.usedAt === undefined && this.props.expiresAt.getTime() > now.getTime();
  }

  use(now: Date): void {
    if (!this.isUsableAt(now)) {
      throw new PasswordResetInvalidError();
    }
    this.props = { ...this.props, usedAt: now };
  }

  get userId(): string {
    return this.props.userId;
  }

  get tokenHash(): string {
    return this.props.tokenHash;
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
