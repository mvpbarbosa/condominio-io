import { describe, expect, it } from 'vitest';
import type { AuthorizationRepository, MembershipContext } from '../ports/authorization.repository';
import { GetMeUseCase } from './get-me.use-case';
import {
  activeUser,
  InMemoryPersonRepository,
  InMemoryUserRepository,
  samplePerson,
} from './identity.fixtures';

const CONTEXT: MembershipContext = {
  membershipId: 'membership-1',
  condominiumId: 'cond-1',
  condominiumName: 'Residencial Aurora',
  timezone: 'America/Sao_Paulo',
  roles: [{ id: 'role-sindico', name: 'sindico' }],
  permissions: ['reservation.approve', 'role.manage'],
};

function setup(platformPermissions: string[] = []) {
  const authorization: AuthorizationRepository = {
    findCondominiumAccess: () => Promise.resolve(null),
    findPlatformPermissions: () => Promise.resolve(platformPermissions),
    findMembershipContexts: (userId) => Promise.resolve(userId === 'user-1' ? [CONTEXT] : []),
  };
  const useCase = new GetMeUseCase(
    new InMemoryUserRepository([activeUser()]),
    new InMemoryPersonRepository([samplePerson()]),
    authorization,
  );
  return { useCase };
}

const query = { userId: 'user-1', tenantId: 'tenant-1' };

const MEMBERSHIP = {
  condominiumId: 'cond-1',
  condominiumName: 'Residencial Aurora',
  timezone: 'America/Sao_Paulo',
  status: 'ACTIVE',
  roleIds: ['role-sindico'],
  roles: [{ id: 'role-sindico', name: 'sindico' }],
  permissions: ['reservation.approve', 'role.manage'],
};

describe('GetMeUseCase', () => {
  it('devolve o usuário com pessoa, condomínios e o que ele pode fazer em cada um', async () => {
    const { useCase } = setup();

    await expect(useCase.execute(query)).resolves.toEqual({
      id: 'user-1',
      email: 'morador@condominio.io',
      status: 'ACTIVE',
      person: {
        id: 'person-1',
        fullName: 'Maria da Silva',
        phone: '+5511987654321',
        cpfLast4: '4725',
      },
      memberships: [MEMBERSHIP],
      platformPermissions: [],
    });
  });

  it('inclui as permissões de plataforma de quem administra a plataforma', async () => {
    const { useCase } = setup(['platform.tenant.manage', 'platform.plan.manage']);

    const me = await useCase.execute(query);

    expect(me.platformPermissions).toEqual(['platform.plan.manage', 'platform.tenant.manage']);
  });

  it('expõe apenas os últimos dígitos do CPF', async () => {
    const { useCase } = setup();
    const me = await useCase.execute(query);

    expect(JSON.stringify(me)).not.toContain('52998224725');
    expect(me.person.cpfLast4).toBe('4725');
  });

  it('não devolve usuário de outro tenant', async () => {
    const { useCase } = setup();

    await expect(useCase.execute({ ...query, tenantId: 'tenant-2' })).rejects.toThrow(
      'User not found',
    );
  });

  it('lista os vínculos ativos do usuário, e nada para quem não tem vínculo', async () => {
    const { useCase } = setup();

    await expect(useCase.listMemberships('user-1')).resolves.toEqual([MEMBERSHIP]);
    await expect(useCase.listMemberships('user-sem-vinculo')).resolves.toEqual([]);
  });
});
