import { Inject, Injectable } from '@nestjs/common';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import { Password } from '../../../../shared/domain/value-objects/password';
import { RefreshToken } from '../../domain/entities/refresh-token';
import { PasswordResetInvalidError, TenantAccessBlockedError } from '../../domain/errors';
import type { SessionTokens } from '../dto/session';
import { ACCESS_TOKEN_ISSUER, type AccessTokenIssuer } from '../ports/access-token-issuer';
import { CLOCK, type Clock } from '../ports/clock';
import { PASSWORD_HASHER, type PasswordHasher } from '../ports/password-hasher';
import {
  PASSWORD_RESET_TOKEN_GENERATOR,
  type PasswordResetTokenGenerator,
} from '../ports/password-reset-token-generator';
import {
  PASSWORD_RESET_REPOSITORY,
  type PasswordResetRepository,
} from '../ports/password-reset.repository';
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

export interface ResetPasswordCommand {
  token: string;
  password: string;
}

// Senha nova pelo link do email: como na troca de senha, todas as sessões do usuário caem, e quem
// redefiniu já entra com uma sessão nova (ADR-0025, ADR-0028).
@Injectable()
export class ResetPasswordUseCase {
  constructor(
    @Inject(PASSWORD_RESET_REPOSITORY) private readonly resets: PasswordResetRepository,
    @Inject(PASSWORD_RESET_TOKEN_GENERATOR) private readonly tokens: PasswordResetTokenGenerator,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly refreshTokens: RefreshTokenRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: PasswordHasher,
    @Inject(ACCESS_TOKEN_ISSUER) private readonly accessTokens: AccessTokenIssuer,
    @Inject(REFRESH_TOKEN_GENERATOR) private readonly refreshTokenGenerator: RefreshTokenGenerator,
    @Inject(SESSION_OPTIONS) private readonly options: SessionOptions,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(TENANT_ACCESS) private readonly tenants: TenantAccess,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: ResetPasswordCommand): Promise<SessionTokens> {
    const password = Password.create(command.password);
    const now = this.clock.now();
    const reset = await this.resets.findByTokenHash(this.tokens.hash(command.token));
    if (!reset?.isUsableAt(now)) {
      throw new PasswordResetInvalidError();
    }
    const user = await this.users.findByIdForSession(reset.userId);
    if (!user?.canAuthenticate) {
      throw new PasswordResetInvalidError();
    }
    if (!(await this.tenants.isActive(user.tenantId))) {
      throw new TenantAccessBlockedError();
    }

    reset.use(now);
    user.changePassword(await this.passwords.hash(password.value), now);
    user.recordLogin(now);
    const generated = this.refreshTokenGenerator.generate();
    const refreshToken = RefreshToken.issue({
      userId: user.id,
      tokenHash: generated.tokenHash,
      expiresAt: refreshTokenExpiry(now, this.options.refreshTokenTtlDays),
      createdAt: now,
    });

    await this.transaction.run(async () => {
      // Dois envios do mesmo link ao mesmo tempo: só o primeiro marca o uso, o outro desfaz tudo.
      await this.resets.markUsed(reset);
      await this.users.save(user);
      await this.refreshTokens.revokeAllForUser(user.id, now);
      await this.refreshTokens.save(refreshToken);
    });
    await this.events.publishAll(user.pullDomainEvents());

    return issueSessionTokens(
      {
        accessTokens: this.accessTokens,
        refreshTokenGenerator: this.refreshTokenGenerator,
        options: this.options,
      },
      {
        userId: user.id,
        tenantId: user.tenantId,
        refreshToken,
        rawRefreshToken: generated.token,
      },
    );
  }
}
