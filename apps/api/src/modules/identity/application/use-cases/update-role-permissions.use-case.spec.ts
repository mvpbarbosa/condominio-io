import { describe, expect, it } from 'vitest';
import { Role } from '../../domain/entities/role';
import { PERMISSIONS } from '../../domain/permissions';
import { InMemoryRoleRepository } from './role.fixtures';
import { UpdateRolePermissionsUseCase } from './update-role-permissions.use-case';
import { CondominiumMembership } from '../../domain/entities/condominium-membership';
import { AdministrativeCapacityError } from '../../domain/errors';
import { FixedClock, InMemoryMembershipRepository } from './identity.fixtures';
import { ImmediateTransactionRunner, RecordingEventPublisher } from './invitation.fixtures';

const NOW = new Date('2026-09-29T12:00:00Z');

function useCaseWith(
  roles: InMemoryRoleRepository,
  events = new RecordingEventPublisher(),
  memberships = new InMemoryMembershipRepository(),
) {
  return new UpdateRolePermissionsUseCase(
    roles,
    memberships,
    new ImmediateTransactionRunner(),
    events,
    new FixedClock(NOW),
  );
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

describe('capacidade administrativa (RN-065)', () => {
  const gestor = () =>
    Role.create({
      id: 'role-gestor',
      condominiumId: 'cond-1',
      name: 'gestor',
      permissionKeys: [PERMISSIONS.roleManage, PERMISSIONS.spaceRead],
    });
  const member = (id: string, roleIds: string[]) =>
    CondominiumMembership.create({ id, userId: `user-${id}`, condominiumId: 'cond-1', roleIds });
  const withoutManagement = {
    roleId: 'role-gestor',
    condominiumId: 'cond-1',
    permissionKeys: [PERMISSIONS.spaceRead],
  };

  it('recusa tirar role.manage do único papel que administra papéis', async () => {
    const roles = new InMemoryRoleRepository([gestor()]);
    const memberships = new InMemoryMembershipRepository(
      [member('m1', ['role-gestor'])],
      [gestor()],
    );
    const useCase = useCaseWith(roles, new RecordingEventPublisher(), memberships);

    await expect(useCase.execute(withoutManagement)).rejects.toBeInstanceOf(
      AdministrativeCapacityError,
    );
    expect(roles.saved).toHaveLength(0);
    expect(memberships.locks).toEqual(['cond-1']);
  });

  it('aceita quando outro membro ativo administra papéis por outro papel', async () => {
    const sindico = Role.create({
      id: 'role-sindico',
      condominiumId: 'cond-1',
      name: 'chefe',
      permissionKeys: [PERMISSIONS.roleManage],
    });
    const roles = new InMemoryRoleRepository([gestor(), sindico]);
    const memberships = new InMemoryMembershipRepository(
      [member('m1', ['role-gestor']), member('m2', ['role-sindico'])],
      [gestor(), sindico],
    );
    const useCase = useCaseWith(roles, new RecordingEventPublisher(), memberships);

    const role = await useCase.execute(withoutManagement);

    expect(role.permissionKeys).toEqual([PERMISSIONS.spaceRead]);
  });

  it('não confere nada quando o papel continua com role.manage', async () => {
    const roles = new InMemoryRoleRepository([gestor()]);
    const useCase = useCaseWith(roles);

    await useCase.execute({
      ...withoutManagement,
      permissionKeys: [PERMISSIONS.roleManage, PERMISSIONS.auditRead],
    });

    expect(roles.saved).toHaveLength(1);
  });
});
