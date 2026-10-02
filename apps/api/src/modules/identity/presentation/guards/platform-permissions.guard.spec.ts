import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import type { AuthorizationRepository } from '../../application/ports/authorization.repository';
import { PERMISSIONS } from '../../domain/permissions';
import type { AuthenticatedRequest } from '../authenticated-request';
import { REQUIRED_PERMISSIONS } from '../require-permissions.decorator';
import { PlatformPermissionsGuard } from './platform-permissions.guard';

function authorizationWith(permissions: string[]): AuthorizationRepository {
  return {
    findCondominiumAccess: () => Promise.resolve(null),
    findPlatformPermissions: () => Promise.resolve(permissions),
    findMembershipContexts: () => Promise.resolve([]),
  };
}

function contextFor(request: AuthenticatedRequest, required?: string[]): ExecutionContext {
  const handler = (): void => undefined;
  if (required) {
    Reflect.defineMetadata(REQUIRED_PERMISSIONS, required, handler);
  }
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => handler,
    getClass: () => class Controller {},
  } as unknown as ExecutionContext;
}

const request = (): AuthenticatedRequest => ({
  headers: {},
  auth: { userId: 'user-1', tenantId: 'tenant-1' },
});

describe('PlatformPermissionsGuard', () => {
  it('libera quem tem a permissão global e guarda a lista na requisição', async () => {
    const guard = new PlatformPermissionsGuard(
      new Reflector(),
      authorizationWith([PERMISSIONS.platformTenantManage]),
    );
    const current = request();

    await expect(
      guard.canActivate(contextFor(current, [PERMISSIONS.platformTenantManage])),
    ).resolves.toBe(true);
    expect(current.platformPermissions).toEqual([PERMISSIONS.platformTenantManage]);
  });

  it('bloqueia quem só tem permissão de condomínio', async () => {
    const guard = new PlatformPermissionsGuard(
      new Reflector(),
      authorizationWith([PERMISSIONS.condominiumManage]),
    );

    await expect(
      guard.canActivate(contextFor(request(), [PERMISSIONS.platformTenantManage])),
    ).rejects.toMatchObject({ response: { code: 'FORBIDDEN' } });
  });

  it('bloqueia requisição sem usuário autenticado', async () => {
    const guard = new PlatformPermissionsGuard(new Reflector(), authorizationWith([]));

    await expect(
      guard.canActivate(contextFor({ headers: {} }, [PERMISSIONS.platformTenantManage])),
    ).rejects.toMatchObject({ response: { code: 'FORBIDDEN' } });
  });
});
