import { describe, expect, it } from 'vitest';
import { Role } from '../../domain/entities/role';
import { PERMISSIONS } from '../../domain/permissions';
import { InMemoryRoleRepository } from './role.fixtures';
import { UpdateRolePermissionsUseCase } from './update-role-permissions.use-case';

function roleWith(overrides: { isSystemDefault?: boolean } = {}): Role {
  return Role.create({
    id: 'role-1',
    condominiumId: 'cond-1',
    name: 'zelador',
    permissionKeys: [PERMISSIONS.spaceRead],
    isSystemDefault: overrides.isSystemDefault,
  });
}

describe('UpdateRolePermissionsUseCase', () => {
  it('substitui as permissões do papel', async () => {
    const roles = new InMemoryRoleRepository([roleWith()]);
    const useCase = new UpdateRolePermissionsUseCase(roles);

    const role = await useCase.execute({
      roleId: 'role-1',
      condominiumId: 'cond-1',
      permissionKeys: [PERMISSIONS.reservationApprove, PERMISSIONS.reservationReject],
    });

    expect(role.permissionKeys).toEqual([
      PERMISSIONS.reservationApprove,
      PERMISSIONS.reservationReject,
    ]);
    expect(roles.saved).toHaveLength(1);
  });

  it('não encontra papel de outro condomínio', async () => {
    const useCase = new UpdateRolePermissionsUseCase(new InMemoryRoleRepository([roleWith()]));

    await expect(
      useCase.execute({
        roleId: 'role-1',
        condominiumId: 'cond-2',
        permissionKeys: [PERMISSIONS.spaceRead],
      }),
    ).rejects.toThrow('Role not found');
  });

  it('recusa alterar papel padrão do sistema', async () => {
    const useCase = new UpdateRolePermissionsUseCase(
      new InMemoryRoleRepository([roleWith({ isSystemDefault: true })]),
    );

    await expect(
      useCase.execute({
        roleId: 'role-1',
        condominiumId: 'cond-1',
        permissionKeys: [PERMISSIONS.spaceRead],
      }),
    ).rejects.toMatchObject({ code: 'SYSTEM_ROLE_IMMUTABLE' });
  });

  it('recusa permissão de plataforma', async () => {
    const useCase = new UpdateRolePermissionsUseCase(new InMemoryRoleRepository([roleWith()]));

    await expect(
      useCase.execute({
        roleId: 'role-1',
        condominiumId: 'cond-1',
        permissionKeys: [PERMISSIONS.platformPlanManage],
      }),
    ).rejects.toMatchObject({ code: 'ROLE_PERMISSION_SCOPE' });
  });
});
