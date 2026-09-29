import { describe, expect, it } from 'vitest';
import { GetMeUseCase } from './get-me.use-case';
import {
  activeUser,
  InMemoryMembershipRepository,
  InMemoryPersonRepository,
  InMemoryUserRepository,
  sampleMembership,
  samplePerson,
} from './identity.fixtures';

function setup() {
  const useCase = new GetMeUseCase(
    new InMemoryUserRepository([activeUser()]),
    new InMemoryPersonRepository([samplePerson()]),
    new InMemoryMembershipRepository([sampleMembership()]),
  );
  return { useCase };
}

const query = { userId: 'user-1', tenantId: 'tenant-1' };

describe('GetMeUseCase', () => {
  it('devolve o usuário com pessoa e vínculos', async () => {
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
      memberships: [{ condominiumId: 'cond-1', status: 'ACTIVE', roleIds: ['role-sindico'] }],
    });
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

  it('lista os vínculos ativos do usuário', async () => {
    const { useCase } = setup();

    await expect(useCase.listMemberships('user-1')).resolves.toEqual([
      { condominiumId: 'cond-1', status: 'ACTIVE', roleIds: ['role-sindico'] },
    ]);
  });

  it('devolve lista vazia para usuário sem vínculo', async () => {
    const { useCase } = setup();

    await expect(useCase.listMemberships('user-sem-vinculo')).resolves.toEqual([]);
  });
});
