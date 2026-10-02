import { describe, expect, it } from 'vitest';
import type { Page, PageRequest } from '../../../../core/pagination/page';
import {
  CondominiumMembership,
  MembershipStatus,
} from '../../domain/entities/condominium-membership';
import { Role } from '../../domain/entities/role';
import {
  AdministrativeCapacityError,
  MemberNotFoundError,
  RoleNotFoundError,
} from '../../domain/errors';
import { PERMISSIONS } from '../../domain/permissions';
import type { MemberDirectory, MemberFilter, MemberView } from '../ports/member-directory';
import { FixedClock, InMemoryMembershipRepository } from './identity.fixtures';
import { ImmediateTransactionRunner, RecordingEventPublisher } from './invitation.fixtures';
import {
  ReactivateMemberUseCase,
  ReplaceMemberRolesUseCase,
  SuspendMemberUseCase,
} from './manage-members.use-cases';
import { InMemoryRoleRepository } from './role.fixtures';

const NOW = new Date('2026-09-30T12:00:00Z');

const role = (id: string, permissionKeys: Role['permissionKeys'], condominiumId = 'cond-1') =>
  Role.create({ id, condominiumId, name: id, permissionKeys: [...permissionKeys] });

const SINDICO = role('sindico', [PERMISSIONS.roleManage, PERMISSIONS.reservationApprove]);
const MORADOR = role('morador', [PERMISSIONS.reservationCreate]);
const PORTARIA = role('portaria', [PERMISSIONS.spaceRead]);
const DE_FORA = role('de-fora', [PERMISSIONS.spaceRead], 'cond-2');

const member = (id: string, roleIds: string[]) =>
  CondominiumMembership.create({ id, userId: `user-${id}`, condominiumId: 'cond-1', roleIds });

// A leitura de verdade é coberta na integração; aqui basta devolver o membro gravado.
class StubMemberDirectory implements MemberDirectory {
  constructor(private readonly memberships: InMemoryMembershipRepository) {}

  findPage(_filter: MemberFilter, _page: PageRequest): Promise<Page<MemberView>> {
    return Promise.reject(new Error('não usado'));
  }

  async findOne(membershipId: string, condominiumId: string): Promise<MemberView | null> {
    const found = await this.memberships.findByIdForCondominium(membershipId, condominiumId);
    return found
      ? {
          membershipId: found.id,
          userId: found.userId,
          personId: `person-of-${found.userId}`,
          fullName: 'Pessoa',
          email: 'pessoa@condominio.io',
          userStatus: 'ACTIVE',
          status: found.status,
          roles: found.roleIds.map((id) => ({ id, name: id })),
          createdAt: NOW,
        }
      : null;
  }
}

function setup(memberships: CondominiumMembership[]) {
  const roles = [SINDICO, MORADOR, PORTARIA, DE_FORA];
  const repository = new InMemoryMembershipRepository(memberships, roles);
  const roleRepository = new InMemoryRoleRepository(roles);
  const directory = new StubMemberDirectory(repository);
  const transaction = new ImmediateTransactionRunner();
  const events = new RecordingEventPublisher();
  const clock = new FixedClock(NOW);
  return {
    repository,
    events,
    transaction,
    replaceRoles: new ReplaceMemberRolesUseCase(
      repository,
      roleRepository,
      directory,
      transaction,
      events,
      clock,
    ),
    suspend: new SuspendMemberUseCase(
      repository,
      roleRepository,
      directory,
      transaction,
      events,
      clock,
    ),
    reactivate: new ReactivateMemberUseCase(repository, directory, events, clock),
  };
}

describe('ReplaceMemberRolesUseCase', () => {
  it('troca os papéis do membro e publica a mudança depois de gravar', async () => {
    const context = setup([member('m1', ['sindico']), member('m2', ['morador'])]);

    const view = await context.replaceRoles.execute({
      condominiumId: 'cond-1',
      membershipId: 'm2',
      roleIds: ['portaria', 'morador'],
    });

    expect(view.roles.map((granted) => granted.id)).toEqual(['morador', 'portaria']);
    expect(context.transaction.calls).toBe(1);
    expect(context.repository.locks).toEqual(['cond-1']);
    expect(context.events.published).toMatchObject([
      {
        name: 'identity.membership.roles-changed',
        membershipId: 'm2',
        before: ['morador'],
        after: ['morador', 'portaria'],
      },
    ]);
  });

  it('recusa papel de outro condomínio ou inexistente', async () => {
    const context = setup([member('m1', ['sindico']), member('m2', ['morador'])]);

    await expect(
      context.replaceRoles.execute({
        condominiumId: 'cond-1',
        membershipId: 'm2',
        roleIds: ['de-fora'],
      }),
    ).rejects.toBeInstanceOf(RoleNotFoundError);
    expect(context.events.published).toEqual([]);
  });

  it('não encontra membro de outro condomínio', async () => {
    const context = setup([member('m1', ['sindico'])]);

    await expect(
      context.replaceRoles.execute({
        condominiumId: 'cond-2',
        membershipId: 'm1',
        roleIds: ['morador'],
      }),
    ).rejects.toBeInstanceOf(MemberNotFoundError);
  });

  it('recusa rebaixar o único membro que administra papéis (RN-065)', async () => {
    const context = setup([member('m1', ['sindico']), member('m2', ['morador'])]);

    await expect(
      context.replaceRoles.execute({
        condominiumId: 'cond-1',
        membershipId: 'm1',
        roleIds: ['morador'],
      }),
    ).rejects.toBeInstanceOf(AdministrativeCapacityError);
    const unchanged = await context.repository.findByIdForCondominium('m1', 'cond-1');
    expect(unchanged?.roleIds).toEqual(['sindico']);
  });

  it('rebaixa quando outro membro ativo continua administrando papéis', async () => {
    const context = setup([member('m1', ['sindico']), member('m2', ['sindico'])]);

    const view = await context.replaceRoles.execute({
      condominiumId: 'cond-1',
      membershipId: 'm1',
      roleIds: ['morador'],
    });

    expect(view.roles.map((granted) => granted.id)).toEqual(['morador']);
  });

  it('administrador suspenso não conta como capacidade que sobra', async () => {
    const suspended = member('m2', ['sindico']);
    suspended.suspend(NOW);
    const context = setup([member('m1', ['sindico']), suspended]);

    await expect(
      context.replaceRoles.execute({
        condominiumId: 'cond-1',
        membershipId: 'm1',
        roleIds: ['morador'],
      }),
    ).rejects.toBeInstanceOf(AdministrativeCapacityError);
  });
});

describe('SuspendMemberUseCase e ReactivateMemberUseCase', () => {
  it('suspende e reativa o membro, publicando cada mudança', async () => {
    const context = setup([member('m1', ['sindico']), member('m2', ['morador'])]);

    const suspended = await context.suspend.execute({
      condominiumId: 'cond-1',
      membershipId: 'm2',
    });
    const reactivated = await context.reactivate.execute({
      condominiumId: 'cond-1',
      membershipId: 'm2',
    });

    expect(suspended.status).toBe(MembershipStatus.Suspended);
    expect(reactivated.status).toBe(MembershipStatus.Active);
    expect(context.events.published.map((event) => event.name)).toEqual([
      'identity.membership.suspended',
      'identity.membership.reactivated',
    ]);
  });

  it('recusa suspender o único membro que administra papéis (RN-065)', async () => {
    const context = setup([member('m1', ['sindico']), member('m2', ['morador'])]);

    await expect(
      context.suspend.execute({ condominiumId: 'cond-1', membershipId: 'm1' }),
    ).rejects.toBeInstanceOf(AdministrativeCapacityError);
    expect(context.repository.locks).toEqual(['cond-1']);
  });

  it('suspender quem já está suspenso não publica nada', async () => {
    const already = member('m2', ['morador']);
    already.suspend(NOW);
    already.pullDomainEvents();
    const context = setup([member('m1', ['sindico']), already]);

    await context.suspend.execute({ condominiumId: 'cond-1', membershipId: 'm2' });

    expect(context.events.published).toEqual([]);
  });

  it('não reativa membro de outro condomínio', async () => {
    const context = setup([member('m2', ['morador'])]);

    await expect(
      context.reactivate.execute({ condominiumId: 'cond-2', membershipId: 'm2' }),
    ).rejects.toBeInstanceOf(MemberNotFoundError);
  });
});
