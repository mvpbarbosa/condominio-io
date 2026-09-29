import { createParamDecorator, ExecutionContext, ForbiddenException } from '@nestjs/common';
import type { CondominiumAccess } from '../application/ports/authorization.repository';
import type { AuthenticatedRequest } from './authenticated-request';

export const CurrentCondominium = createParamDecorator(
  (_data: unknown, context: ExecutionContext): CondominiumAccess => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.condominium) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Missing condominium context' });
    }
    return request.condominium;
  },
);
