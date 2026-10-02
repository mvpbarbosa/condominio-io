import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { EnvironmentVariables } from '../../../../core/config/env.validation';
import type {
  AccessTokenClaims,
  AccessTokenIssuer,
} from '../../application/ports/access-token-issuer';

interface RawClaims {
  sub?: unknown;
  tenantId?: unknown;
}

@Injectable()
export class JwtAccessTokenIssuer implements AccessTokenIssuer {
  private readonly secret: string;
  private readonly ttlSeconds: number;

  constructor(
    private readonly jwt: JwtService,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    this.secret = config.get('JWT_ACCESS_SECRET', { infer: true });
    this.ttlSeconds = config.get('ACCESS_TOKEN_TTL_SECONDS', { infer: true });
  }

  issue(claims: AccessTokenClaims): Promise<string> {
    return this.jwt.signAsync(
      { tenantId: claims.tenantId },
      { subject: claims.sub, secret: this.secret, expiresIn: this.ttlSeconds },
    );
  }

  async verify(token: string): Promise<AccessTokenClaims> {
    let payload: RawClaims;
    try {
      payload = await this.jwt.verifyAsync<RawClaims>(token, { secret: this.secret });
    } catch {
      throw new UnauthorizedException('Invalid access token');
    }

    if (typeof payload.sub !== 'string' || typeof payload.tenantId !== 'string') {
      throw new UnauthorizedException('Invalid access token');
    }
    return { sub: payload.sub, tenantId: payload.tenantId };
  }
}
