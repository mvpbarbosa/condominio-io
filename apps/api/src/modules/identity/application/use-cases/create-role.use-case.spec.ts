import { describe, expect, it } from 'vitest';
import { Role } from '../../domain/entities/role';
import { PERMISSIONS } from '../../domain/permissions';
import { CreateRoleUseCase } from './create-role.use-case';
import { InMemoryRoleRepository } from './role.fixtures';

const command = {
  condominiumId: 'cond-1',
  name: 'zelador',
  permissionKeys: [PERMISSIONS.spaceRead],
};

describe('CreateRoleUseCase', () => {
  it('cria o papel no condomínio do contexto', async () => {
    const roles = new InMemoryRoleRepository();
    const useCase = new CreateRoleUseCase(roles);

    const role = await useCase.execute(command);

    expect(role.condominiumId).toBe('cond-1');
    expect(role.permissionKeys).toEqual([PERMISSIONS.spaceRead]);
    expect(roles.saved).toHaveLength(1);
  });

  it('recusa nome já usado no condomínio', async () => {
    const existing = Role.create(command);
    const roles = new InMemoryRoleRepository([existing]);
    const useCase = new CreateRoleUseCase(roles);

    await expect(useCase.execute(command)).rejects.toMatchObject({ code: 'ROLE_NAME_TAKEN' });
    expect(roles.saved).toHaveLength(0);
  });

  it('permite o mesmo nome em condomínios diferentes', async () => {
    const roles = new InMemoryRoleRepository([Role.create(command)]);
    const useCase = new CreateRoleUseCase(roles);

    await expect(useCase.execute({ ...command, condominiumId: 'cond-2' })).resolves.toMatchObject({
      name: 'zelador',
    });
  });

  it('recusa permissão de plataforma', async () => {
    const useCase = new CreateRoleUseCase(new InMemoryRoleRepository());

    await expect(
      useCase.execute({ ...command, permissionKeys: [PERMISSIONS.platformTenantManage] }),
    ).rejects.toMatchObject({ code: 'ROLE_PERMISSION_SCOPE' });
  });
});
