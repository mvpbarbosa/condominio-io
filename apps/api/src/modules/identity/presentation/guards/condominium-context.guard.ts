import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import {
  AUTHORIZATION_REPOSITORY,
  type AuthorizationRepository,
} from '../../application/ports/authorization.repository';
import {
  CONDOMINIUM_HEADER,
  CONDOMINIUM_PARAM,
  type AuthenticatedRequest,
} from '../authenticated-request';

// Resolve o condomínio do contexto e confirma a cadeia autenticação -> membership ativa ->
// tenant do recurso (docs/03). Permissão é conferida depois, pelo PermissionsGuard.
@Injectable()
export class CondominiumContextGuard implements CanActivate {
  constructor(
    @Inject(AUTHORIZATION_REPOSITORY) private readonly authorization: AuthorizationRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const auth = request.auth;
    if (!auth) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Missing authenticated user' });
    }

    const condominiumId = this.resolveCondominiumId(request);
    if (!condominiumId) {
      throw new BadRequestException({
        code: 'CONDOMINIUM_CONTEXT_MISSING',
        message: `Header ${CONDOMINIUM_HEADER} is required`,
      });
    }

    const access = await this.authorization.findCondominiumAccess(auth.userId, condominiumId);
    if (!access) {
      throw new ForbiddenException({
        code: 'MEMBERSHIP_REQUIRED',
        message: 'No active membership for this condominium',
      });
    }
    if (access.tenantId !== auth.tenantId) {
      throw new ForbiddenException({
        code: 'TENANT_MISMATCH',
        message: 'Condominium belongs to another tenant',
      });
    }

    request.condominium = access;
    return true;
  }

  // O path manda quando a rota é aninhada em condomínio. Header divergente é erro do cliente e
  // não uma escolha silenciosa entre dois contextos.
  private resolveCondominiumId(request: AuthenticatedRequest): string | undefined {
    const header = request.headers[CONDOMINIUM_HEADER];
    const fromHeader = Array.isArray(header) ? header[0] : header;
    const fromPath = request.params?.[CONDOMINIUM_PARAM];

    if (fromPath && fromHeader && fromPath !== fromHeader) {
      throw new BadRequestException({
        code: 'CONDOMINIUM_CONTEXT_MISMATCH',
        message: `Header ${CONDOMINIUM_HEADER} does not match the condominium in the path`,
      });
    }
    return fromPath ?? fromHeader;
  }
}
