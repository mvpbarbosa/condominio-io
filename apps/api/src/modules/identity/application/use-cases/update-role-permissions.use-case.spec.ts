import { describe, expect, it } from 'vitest';
import { Role } from '../../domain/entities/role';
import { PERMISSIONS } from '../../domain/permissions';
import { InMemoryRoleRepository } from './role.fixtures';
import { UpdateRolePermissionsUseCase } from './update-role-permissions.use-case';
import { FixedClock } from './identity.fixtures';
import { RecordingEventPublisher } from './invitation.fixtures';

const NOW = new Date('2026-09-29T12:00:00Z');

function useCaseWith(roles: InMemoryRoleRepository, events = new RecordingEventPublisher()) {
  return new UpdateRolePermissionsUseCase(roles, events, new FixedClock(NOW));
}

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
    const useCase = useCaseWith(roles);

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
    const useCase = useCaseWith(new InMemoryRoleRepository([roleWith()]));

    await expect(
      useCase.execute({
        roleId: 'role-1',
        condominiumId: 'cond-2',
        permissionKeys: [PERMISSIONS.spaceRead],
      }),
    ).rejects.toThrow('Role not found');
  });

  it('recusa alterar papel padrão do sistema', async () => {
    const useCase = useCaseWith(new InMemoryRoleRepository([roleWith({ isSystemDefault: true })]));

    await expect(
      useCase.execute({
        roleId: 'role-1',
        condominiumId: 'cond-1',
        permissionKeys: [PERMISSIONS.spaceRead],
      }),
    ).rejects.toMatchObject({ code: 'SYSTEM_ROLE_IMMUTABLE' });
  });

  it('recusa permissão de plataforma', async () => {
    const useCase = useCaseWith(new InMemoryRoleRepository([roleWith()]));

    await expect(
      useCase.execute({
        roleId: 'role-1',
        condominiumId: 'cond-1',
        permissionKeys: [PERMISSIONS.platformPlanManage],
      }),
    ).rejects.toMatchObject({ code: 'ROLE_PERMISSION_SCOPE' });
  });
});

describe('PermissionChanged', () => {
  it('publica o antes e o depois quando as permissões mudam, e nada quando não mudam', async () => {
    const events = new RecordingEventPublisher();
    const useCase = useCaseWith(new InMemoryRoleRepository([roleWith()]), events);

    await useCase.execute({
      roleId: 'role-1',
      condominiumId: 'cond-1',
      permissionKeys: [PERMISSIONS.spaceRead, PERMISSIONS.reservationApprove],
    });
    await useCase.execute({
      roleId: 'role-1',
      condominiumId: 'cond-1',
      permissionKeys: [PERMISSIONS.reservationApprove, PERMISSIONS.spaceRead],
    });

    expect(events.published).toHaveLength(1);
    expect(events.published[0]).toMatchObject({
      name: 'identity.role.permissions-changed',
      roleId: 'role-1',
      before: [PERMISSIONS.spaceRead],
      after: [PERMISSIONS.reservationApprove, PERMISSIONS.spaceRead].sort(),
    });
  });
});
