import { Inject, Injectable } from '@nestjs/common';
import { Email } from '../../../../shared/domain/value-objects/email';
import { RefreshToken } from '../../domain/entities/refresh-token';
import { InvalidCredentialsError, TenantAccessBlockedError } from '../../domain/errors';
import type { SessionTokens } from '../dto/session';
import { ACCESS_TOKEN_ISSUER, type AccessTokenIssuer } from '../ports/access-token-issuer';
import { CLOCK, type Clock } from '../ports/clock';
import { PASSWORD_HASHER, type PasswordHasher } from '../ports/password-hasher';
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

export interface LoginCommand {
  email: string;
  password: string;
}

// Hash descartável usado quando o email não existe, para a resposta não ficar mais rápida em
// email inexistente do que em senha errada (evita enumeração de contas por tempo).
const DUMMY_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$c29tZS1zYWx0LXZhbHVl$0000000000000000000000000000000000000000000';

@Injectable()
export class LoginUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly refreshTokens: RefreshTokenRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: PasswordHasher,
    @Inject(ACCESS_TOKEN_ISSUER) private readonly accessTokens: AccessTokenIssuer,
    @Inject(REFRESH_TOKEN_GENERATOR) private readonly refreshTokenGenerator: RefreshTokenGenerator,
    @Inject(SESSION_OPTIONS) private readonly options: SessionOptions,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(TENANT_ACCESS) private readonly tenants: TenantAccess,
  ) {}

  async execute(command: LoginCommand): Promise<SessionTokens> {
    const email = Email.create(command.email);
    const user = await this.users.findByEmail(email.value);
    const storedHash = user?.canAuthenticate ? user.passwordHash : undefined;

    const matches = await this.passwords.verify(storedHash ?? DUMMY_HASH, command.password);
    if (!user || !storedHash || !matches) {
      throw new InvalidCredentialsError();
    }
    // Só depois da senha certa, para a resposta não revelar a situação do tenant a quem não tem a conta.
    if (!(await this.tenants.isActive(user.tenantId))) {
      throw new TenantAccessBlockedError();
    }

    const now = this.clock.now();
    user.recordLogin(now);
    await this.users.save(user);

    const generated = this.refreshTokenGenerator.generate();
    const refreshToken = RefreshToken.issue({
      userId: user.id,
      tokenHash: generated.tokenHash,
      expiresAt: refreshTokenExpiry(now, this.options.refreshTokenTtlDays),
      createdAt: now,
    });
    await this.refreshTokens.save(refreshToken);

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
