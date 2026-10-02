import { Inject, Injectable } from '@nestjs/common';
import {
  SessionInvalidError,
  SessionReuseDetectedError,
  TenantAccessBlockedError,
} from '../../domain/errors';
import type { SessionTokens } from '../dto/session';
import { ACCESS_TOKEN_ISSUER, type AccessTokenIssuer } from '../ports/access-token-issuer';
import { CLOCK, type Clock } from '../ports/clock';
import {
  REFRESH_TOKEN_GENERATOR,
  type RefreshTokenGenerator,
} from '../ports/refresh-token-generator';
import {
  REFRESH_TOKEN_REPOSITORY,
  type RefreshTokenRepository,
} from '../ports/refresh-token.repository';
import { SESSION_OPTIONS, type SessionOptions } from '../ports/session-options';
import { TENANT_ACCESS, type TenantAccess } from '../ports/tenant-access';
import { USER_REPOSITORY, type UserRepository } from '../ports/user.repository';
import { issueSessionTokens, refreshTokenExpiry } from './issue-session';

export interface RefreshSessionCommand {
  refreshToken: string;
}

@Injectable()
export class RefreshSessionUseCase {
  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly refreshTokens: RefreshTokenRepository,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(ACCESS_TOKEN_ISSUER) private readonly accessTokens: AccessTokenIssuer,
    @Inject(REFRESH_TOKEN_GENERATOR) private readonly refreshTokenGenerator: RefreshTokenGenerator,
    @Inject(SESSION_OPTIONS) private readonly options: SessionOptions,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(TENANT_ACCESS) private readonly tenants: TenantAccess,
  ) {}

  async execute(command: RefreshSessionCommand): Promise<SessionTokens> {
    const now = this.clock.now();
    const presented = await this.refreshTokens.findByHash(
      this.refreshTokenGenerator.hash(command.refreshToken),
    );
    if (!presented) {
      throw new SessionInvalidError();
    }

    if (!presented.isActive(now)) {
      // Reuso é o token que já foi substituído por outro reaparecendo: sinal de vazamento, que
      // derruba a família. Revogado sem substituto é logout, bloqueio ou família já derrubada.
      if (presented.replacedByTokenId !== undefined) {
        await this.refreshTokens.revokeFamily(presented.familyId, now);
        throw new SessionReuseDetectedError();
      }
      throw new SessionInvalidError();
    }

    const user = await this.users.findByIdForSession(presented.userId);
    if (!user?.canAuthenticate) {
      await this.refreshTokens.revokeFamily(presented.familyId, now);
      throw new SessionInvalidError();
    }
    // A família fica viva: se a plataforma reativar o tenant, o refresh volta a funcionar.
    if (!(await this.tenants.isActive(user.tenantId))) {
      throw new TenantAccessBlockedError();
    }

    const generated = this.refreshTokenGenerator.generate();
    const next = presented.rotate({
      tokenHash: generated.tokenHash,
      expiresAt: refreshTokenExpiry(now, this.options.refreshTokenTtlDays),
      at: now,
    });
    await this.refreshTokens.saveRotation(presented, next);

    return issueSessionTokens(
      {
        accessTokens: this.accessTokens,
        refreshTokenGenerator: this.refreshTokenGenerator,
        options: this.options,
      },
      {
        userId: user.id,
        tenantId: user.tenantId,
        refreshToken: next,
        rawRefreshToken: generated.token,
      },
    );
  }
}
