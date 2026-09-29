import { describe, expect, it } from 'vitest';
import { PERMISSIONS, SYSTEM_ROLES } from '../permissions';
import { Role } from './role';

const condominiumRole = {
  condominiumId: 'cond-1',
  name: 'zelador',
  permissionKeys: [PERMISSIONS.spaceRead, PERMISSIONS.reservationRead],
};

describe('Role', () => {
  it('cria papel de condomínio normalizando o nome', () => {
    const role = Role.create({ ...condominiumRole, name: '  zelador  noturno ' });

    expect(role.name).toBe('zelador noturno');
    expect(role.isGlobal).toBe(false);
    expect(role.isSystemDefault).toBe(false);
  });

  it('remove permissões repetidas', () => {
    const role = Role.create({
      ...condominiumRole,
      permissionKeys: [PERMISSIONS.spaceRead, PERMISSIONS.spaceRead],
    });

    expect(role.permissionKeys).toEqual([PERMISSIONS.spaceRead]);
  });

  it.each(['', 'a', 'x'.repeat(61)])('rejeita nome %j', (name) => {
    expect(() => Role.create({ ...condominiumRole, name })).toThrow('name is invalid');
  });

  it('rejeita chave fora do catálogo', () => {
    expect(() =>
      Role.create({ ...condominiumRole, permissionKeys: ['inventada.permissao'] as never }),
    ).toThrow('permissions is invalid');
  });

  it('impede permissão de plataforma em papel de condomínio', () => {
    expect(() =>
      Role.create({ ...condominiumRole, permissionKeys: [PERMISSIONS.platformTenantManage] }),
    ).toThrow('Condominium role cannot hold platform permissions');
  });

  it('impede permissão de condomínio em papel global', () => {
    expect(() =>
      Role.create({ name: SYSTEM_ROLES.platformAdmin, permissionKeys: [PERMISSIONS.spaceRead] }),
    ).toThrow('Global role accepts only platform permissions');
  });

  it('aceita papel global só com permissões de plataforma', () => {
    const role = Role.create({
      name: SYSTEM_ROLES.platformAdmin,
      permissionKeys: [PERMISSIONS.platformTenantManage, PERMISSIONS.platformPlanManage],
      isSystemDefault: true,
    });

    expect(role.isGlobal).toBe(true);
    expect(role.condominiumId).toBeUndefined();
  });

  it('substitui as permissões de papel comum', () => {
    const role = Role.create(condominiumRole);
    role.replacePermissions([PERMISSIONS.reservationApprove]);

    expect(role.permissionKeys).toEqual([PERMISSIONS.reservationApprove]);
  });

  it('recusa alterar permissões de papel padrão do sistema', () => {
    const role = Role.create({ ...condominiumRole, isSystemDefault: true });

    expect(() => role.replacePermissions([PERMISSIONS.spaceRead])).toThrow(
      'System default role cannot be changed',
    );
  });
});
