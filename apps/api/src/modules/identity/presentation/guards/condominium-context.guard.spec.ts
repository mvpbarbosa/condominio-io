import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type {
  AuthorizationRepository,
  CondominiumAccess,
} from '../../application/ports/authorization.repository';
import { PERMISSIONS } from '../../domain/permissions';
import { CONDOMINIUM_HEADER, type AuthenticatedRequest } from '../authenticated-request';
import { CondominiumContextGuard } from './condominium-context.guard';

const access: CondominiumAccess = {
  membershipId: 'membership-1',
  condominiumId: 'cond-1',
  tenantId: 'tenant-1',
  permissions: [PERMISSIONS.roleManage],
};

function authorizationReturning(result: CondominiumAccess | null): AuthorizationRepository {
  return {
    findCondominiumAccess: () => Promise.resolve(result),
    findPlatformPermissions: () => Promise.resolve([]),
  };
}

function contextFor(request: AuthenticatedRequest): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function requestWith(headers: Record<string, string>, tenantId = 'tenant-1'): AuthenticatedRequest {
  return { headers, auth: { userId: 'user-1', tenantId } };
}

describe('CondominiumContextGuard', () => {
  it('resolve o contexto e guarda as permissões da membership', async () => {
    const guard = new CondominiumContextGuard(authorizationReturning(access));
    const request = requestWith({ [CONDOMINIUM_HEADER]: 'cond-1' });

    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
    expect(request.condominium).toEqual(access);
  });

  it('exige o header do condomínio', async () => {
    const guard = new CondominiumContextGuard(authorizationReturning(access));

    await expect(guard.canActivate(contextFor(requestWith({})))).rejects.toMatchObject({
      response: { code: 'CONDOMINIUM_CONTEXT_MISSING' },
    });
  });

  it('bloqueia quem não tem membership ativa', async () => {
    const guard = new CondominiumContextGuard(authorizationReturning(null));

    await expect(
      guard.canActivate(contextFor(requestWith({ [CONDOMINIUM_HEADER]: 'cond-1' }))),
    ).rejects.toMatchObject({ response: { code: 'MEMBERSHIP_REQUIRED' } });
  });

  it('bloqueia condomínio de outro tenant', async () => {
    const guard = new CondominiumContextGuard(authorizationReturning(access));

    await expect(
      guard.canActivate(contextFor(requestWith({ [CONDOMINIUM_HEADER]: 'cond-1' }, 'tenant-2'))),
    ).rejects.toMatchObject({ response: { code: 'TENANT_MISMATCH' } });
  });

  it('bloqueia requisição sem usuário autenticado', async () => {
    const guard = new CondominiumContextGuard(authorizationReturning(access));

    await expect(
      guard.canActivate(contextFor({ headers: { [CONDOMINIUM_HEADER]: 'cond-1' } })),
    ).rejects.toMatchObject({ response: { code: 'FORBIDDEN' } });
  });
});
