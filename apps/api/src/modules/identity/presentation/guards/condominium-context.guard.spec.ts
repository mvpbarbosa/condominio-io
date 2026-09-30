import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type {
  AuthorizationRepository,
  CondominiumAccess,
} from '../../application/ports/authorization.repository';
import { PERMISSIONS } from '../../domain/permissions';
import {
  CONDOMINIUM_HEADER,
  CONDOMINIUM_PARAM,
  type AuthenticatedRequest,
} from '../authenticated-request';
import { CondominiumContextGuard } from './condominium-context.guard';

const access: CondominiumAccess = {
  membershipId: 'membership-1',
  condominiumId: 'cond-1',
  tenantId: 'tenant-1',
  timezone: 'America/Sao_Paulo',
  permissions: [PERMISSIONS.roleManage],
};

function authorizationReturning(result: CondominiumAccess | null): AuthorizationRepository {
  return {
    findCondominiumAccess: () => Promise.resolve(result),
    findPlatformPermissions: () => Promise.resolve([]),
    findMembershipContexts: () => Promise.resolve([]),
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

  it('aceita o condomínio pelo path, sem header', async () => {
    const guard = new CondominiumContextGuard(authorizationReturning(access));
    const request: AuthenticatedRequest = {
      headers: {},
      auth: { userId: 'user-1', tenantId: 'tenant-1' },
      params: { [CONDOMINIUM_PARAM]: 'cond-1' },
    };

    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
    expect(request.condominium).toEqual(access);
  });

  it('recusa header divergente do condomínio do path', async () => {
    const guard = new CondominiumContextGuard(authorizationReturning(access));
    const request: AuthenticatedRequest = {
      headers: { [CONDOMINIUM_HEADER]: 'cond-2' },
      auth: { userId: 'user-1', tenantId: 'tenant-1' },
      params: { [CONDOMINIUM_PARAM]: 'cond-1' },
    };

    await expect(guard.canActivate(contextFor(request))).rejects.toMatchObject({
      response: { code: 'CONDOMINIUM_CONTEXT_MISMATCH' },
    });
  });
});
