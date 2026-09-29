import { RefreshToken } from '../../domain/entities/refresh-token';
import type { SessionTokens } from '../dto/session';
import type { AccessTokenIssuer } from '../ports/access-token-issuer';
import type { RefreshTokenGenerator } from '../ports/refresh-token-generator';
import type { SessionOptions } from '../ports/session-options';

const MS_PER_DAY = 86_400_000;

export interface IssueSessionDependencies {
  accessTokens: AccessTokenIssuer;
  refreshTokenGenerator: RefreshTokenGenerator;
  options: SessionOptions;
}

export function refreshTokenExpiry(now: Date, ttlDays: number): Date {
  return new Date(now.getTime() + ttlDays * MS_PER_DAY);
}

// Emissão compartilhada entre login e refresh: mantém o formato do par de tokens em um só lugar.
export async function issueSessionTokens(
  deps: IssueSessionDependencies,
  input: { userId: string; tenantId: string; refreshToken: RefreshToken; rawRefreshToken: string },
): Promise<SessionTokens> {
  const accessToken = await deps.accessTokens.issue({
    sub: input.userId,
    tenantId: input.tenantId,
  });

  return {
    accessToken,
    accessTokenExpiresInSeconds: deps.options.accessTokenTtlSeconds,
    refreshToken: input.rawRefreshToken,
    refreshTokenExpiresAt: input.refreshToken.expiresAt,
  };
}
