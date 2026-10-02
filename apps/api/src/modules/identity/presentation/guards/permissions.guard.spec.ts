import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { PERMISSIONS } from '../../domain/permissions';
import type { AuthenticatedRequest } from '../authenticated-request';
import { PermissionsGuard } from './permissions.guard';

function contextWith(permissions: string[]): ExecutionContext {
  const request: AuthenticatedRequest = {
    headers: {},
    condominium: {
      membershipId: 'membership-1',
      condominiumId: 'cond-1',
      tenantId: 'tenant-1',
      timezone: 'America/Sao_Paulo',
      permissions,
    },
  };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => () => undefined,
    getClass: () => class Controller {},
  } as unknown as ExecutionContext;
}

function guardRequiring(required: string[] | undefined): PermissionsGuard {
  const reflector = new Reflector();
  reflector.getAllAndOverride = () => required as string[];
  return new PermissionsGuard(reflector);
}

describe('PermissionsGuard', () => {
  it('libera quando a rota não exige permissão', () => {
    expect(guardRequiring(undefined).canActivate(contextWith([]))).toBe(true);
  });

  it('libera quando a permissão exigida está concedida', () => {
    const guard = guardRequiring([PERMISSIONS.roleManage]);

    expect(guard.canActivate(contextWith([PERMISSIONS.roleManage]))).toBe(true);
  });

  it('bloqueia e diz qual permissão falta', () => {
    const guard = guardRequiring([PERMISSIONS.roleManage]);

    expect(() => guard.canActivate(contextWith([PERMISSIONS.spaceRead]))).toThrow(
      'Missing permission: role.manage',
    );
  });

  it('bloqueia quando não há contexto de condomínio', () => {
    const guard = guardRequiring([PERMISSIONS.roleManage]);
    const context = {
      switchToHttp: () => ({ getRequest: (): AuthenticatedRequest => ({ headers: {} }) }),
      getHandler: () => () => undefined,
      getClass: () => class Controller {},
    } as unknown as ExecutionContext;

    expect(() => guard.canActivate(context)).toThrow('Missing permission: role.manage');
  });
});
