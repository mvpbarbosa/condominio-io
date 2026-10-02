import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ACCESS_TOKEN_ISSUER,
  type AccessTokenIssuer,
} from '../../application/ports/access-token-issuer';
import { RequestContext } from '../../../../core/context/request-context';
import type { AuthenticatedRequest } from '../authenticated-request';

const BEARER = /^Bearer (.+)$/;

// Autenticação apenas: membership e permissão ficam no CondominiumContextGuard e nos guards de
// permissão.
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(@Inject(ACCESS_TOKEN_ISSUER) private readonly accessTokens: AccessTokenIssuer) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    const match = typeof header === 'string' ? BEARER.exec(header) : null;
    if (!match) {
      throw new UnauthorizedException('Missing bearer token');
    }

    const claims = await this.accessTokens.verify(match[1]);
    request.auth = { userId: claims.sub, tenantId: claims.tenantId };
    RequestContext.setActor(claims.sub, claims.tenantId);
    return true;
  }
}
