import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AUTHORIZATION_REPOSITORY,
  type AuthorizationRepository,
} from '../../application/ports/authorization.repository';
import type { AuthenticatedRequest } from '../authenticated-request';
import { REQUIRED_PERMISSIONS } from '../require-permissions.decorator';

// Rota de plataforma não tem condomínio no contexto: a permissão vem de papel global ligado ao
// usuário (user_roles), nunca de membership (ADR-0009).
@Injectable()
export class PlatformPermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AUTHORIZATION_REPOSITORY) private readonly authorization: AuthorizationRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const auth = request.auth;
    if (!auth) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Missing authenticated user' });
    }

    const granted = await this.authorization.findPlatformPermissions(auth.userId);
    request.platformPermissions = granted;

    const missing = (required ?? []).filter((permission) => !granted.includes(permission));
    if (missing.length > 0) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: `Missing platform permission: ${missing.join(', ')}`,
      });
    }
    return true;
  }
}
