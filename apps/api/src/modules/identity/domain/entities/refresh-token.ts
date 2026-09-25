import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';

export interface RefreshTokenProps {
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  revokedAt?: Date;
  replacedByTokenId?: string;
}

export interface IssueRefreshTokenInput {
  id?: string;
  userId: string;
  familyId?: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt?: Date;
}

export interface RotateRefreshTokenInput {
  id?: string;
  tokenHash: string;
  expiresAt: Date;
  at?: Date;
}

// Sessão de refresh: guarda só o hash do token e mantém a família do login, o que permite
// revogar todas as sessões derivadas quando um token já rotacionado reaparece (ADR-0008).
export class RefreshToken extends AggregateRoot {
  private constructor(
    id: string,
    private props: RefreshTokenProps,
  ) {
    super(id);
  }

  static issue(input: IssueRefreshTokenInput): RefreshToken {
    const id = input.id ?? randomUUID();
    return new RefreshToken(id, {
      userId: input.userId,
      familyId: input.familyId ?? id,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      createdAt: input.createdAt ?? new Date(),
    });
  }

  static restore(id: string, props: RefreshTokenProps): RefreshToken {
    return new RefreshToken(id, props);
  }

  isActive(now: Date): boolean {
    return this.props.revokedAt === undefined && this.props.expiresAt.getTime() > now.getTime();
  }

  revoke(at: Date): void {
    this.props = { ...this.props, revokedAt: this.props.revokedAt ?? at };
  }

  rotate(input: RotateRefreshTokenInput): RefreshToken {
    const at = input.at ?? new Date();
    const next = RefreshToken.issue({
      id: input.id,
      userId: this.props.userId,
      familyId: this.props.familyId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      createdAt: at,
    });
    this.props = {
      ...this.props,
      revokedAt: this.props.revokedAt ?? at,
      replacedByTokenId: next.id,
    };
    return next;
  }

  get userId(): string {
    return this.props.userId;
  }

  get familyId(): string {
    return this.props.familyId;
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

  get revokedAt(): Date | undefined {
    return this.props.revokedAt;
  }

  get replacedByTokenId(): string | undefined {
    return this.props.replacedByTokenId;
  }
}
