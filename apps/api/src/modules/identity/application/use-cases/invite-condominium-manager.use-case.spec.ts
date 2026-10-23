import { describe, expect, it } from 'vitest';
import { Role } from '../../domain/entities/role';
import { PERMISSIONS, SYSTEM_ROLES } from '../../domain/permissions';
import { CreateInvitationUseCase } from './create-invitation.use-case';
import {
  FakeTenantAccess,
  FixedClock,
  InMemoryPersonRepository,
  InMemoryUserRepository,
} from './identity.fixtures';
import {
  FakeCpfHasher,
  ImmediateTransactionRunner,
  INVITATION_TEST_OPTIONS,
  InMemoryInvitationRepository,
  RecordingEventPublisher,
  SequentialInvitationTokenGenerator,
} from './invitation.fixtures';
import { InviteCondominiumManagerUseCase } from './invite-condominium-manager.use-case';
import { RecordingMailSender, TEST_APP_LINKS } from './password-reset.fixtures';
import { InMemoryRoleRepository } from './role.fixtures';

const NOW = new Date('2026-09-30T12:00:00Z');

const SINDICO = Role.create({
  id: 'role-sindico',
  condominiumId: 'cond-1',
  name: SYSTEM_ROLES.sindico,
  isSystemDefault: true,
  permissionKeys: [PERMISSIONS.condominiumManage],
});

const ADMINISTRADOR = Role.create({
  id: 'role-administrador',
  condominiumId: 'cond-1',
  name: SYSTEM_ROLES.administrador,
  isSystemDefault: true,
  permissionKeys: [PERMISSIONS.roleManage],
});

function setup(blockedTenants: string[] = []) {
  const roles = new InMemoryRoleRepository([SINDICO, ADMINISTRADOR]);
  const invitations = new InMemoryInvitationRepository();
  const mail = new RecordingMailSender();
  const createInvitation = new CreateInvitationUseCase(
    new InMemoryPersonRepository(),
    new InMemoryUserRepository(),
    invitations,
    new FakeCpfHasher(),
    new SequentialInvitationTokenGenerator(),
    INVITATION_TEST_OPTIONS,
    new ImmediateTransactionRunner(),
    new RecordingEventPublisher(),
    new FixedClock(NOW),
    roles,
    mail,
    TEST_APP_LINKS,
  );
  const tenants = new FakeTenantAccess(blockedTenants, { 'cond-1': 'tenant-1' });
  return {
    invitations,
    useCase: new InviteCondominiumManagerUseCase(tenants, roles, createInvitation),
  };
}

const command = {
  condominiumId: 'cond-1',
  fullName: 'Administradora Nova',
  email: 'administradora@exemplo.com',
  cpf: '390.533.447-05',
};

describe('InviteCondominiumManagerUseCase', () => {
  it('convida no tenant do condomínio, e o aceite concede o papel administrador', async () => {
    const context = setup();

    const result = await context.useCase.execute(command);

    expect(result.token).toBe('invite-token-1');
    expect(result.invitation).toMatchObject({
      tenantId: 'tenant-1',
      condominiumId: 'cond-1',
      roleId: 'role-administrador',
      context: 'onboarding',
    });
  });

  it('condomínio desconhecido responde 404', async () => {
    const context = setup();

    await expect(
      context.useCase.execute({ ...command, condominiumId: 'cond-sumido' }),
    ).rejects.toMatchObject({ response: { code: 'CONDOMINIUM_NOT_FOUND' } });
    expect(context.invitations.saved).toHaveLength(0);
  });

  it('tenant suspenso não recebe convite', async () => {
    const context = setup(['tenant-1']);

    await expect(context.useCase.execute(command)).rejects.toMatchObject({
      response: { code: 'TENANT_NOT_ACTIVE' },
    });
  });
});
