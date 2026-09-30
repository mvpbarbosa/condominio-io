import { beforeEach, describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { Email } from '../../../../shared/domain/value-objects/email';
import {
  CondominiumMembership,
  MembershipStatus,
} from '../../domain/entities/condominium-membership';
import { Invitation, InvitationChannel, InvitationStatus } from '../../domain/entities/invitation';
import { Role } from '../../domain/entities/role';
import { User, UserStatus } from '../../domain/entities/user';
import {
  InvitationExpiredError,
  InvitationInvalidError,
  UserBlockedError,
} from '../../domain/errors';
import { PERMISSIONS, SYSTEM_ROLES } from '../../domain/permissions';
import { AcceptInvitationUseCase } from './accept-invitation.use-case';
import {
  FakeAccessTokenIssuer,
  FakePasswordHasher,
  FakeTenantAccess,
  FixedClock,
  InMemoryMembershipRepository,
  InMemoryRefreshTokenRepository,
  InMemoryUserRepository,
  SequentialRefreshTokenGenerator,
  SESSION_TEST_OPTIONS,
} from './identity.fixtures';
import {
  ImmediateTransactionRunner,
  InMemoryInvitationRepository,
  RecordingEventPublisher,
  SequentialInvitationTokenGenerator,
} from './invitation.fixtures';
import { InMemoryRoleRepository } from './role.fixtures';

const NOW = new Date('2026-09-29T12:00:00Z');
const PASSWORD = 'senha-bem-forte';
const TOKEN = 'invite-token-1';

function residentRole(): Role {
  return Role.create({
    id: 'role-morador',
    condominiumId: 'cond-1',
    name: SYSTEM_ROLES.morador,
    isSystemDefault: true,
    permissionKeys: [PERMISSIONS.reservationCreate],
  });
}

function invitedUser(): User {
  return User.invite({
    id: 'user-1',
    tenantId: 'tenant-1',
    personId: 'person-1',
    email: Email.create('maria@exemplo.com'),
  });
}

function pendingInvitation(
  expiresAt = new Date('2026-10-02T12:00:00Z'),
  roleId?: string,
): Invitation {
  const invitation = Invitation.issue({
    id: 'invitation-1',
    tenantId: 'tenant-1',
    condominiumId: 'cond-1',
    personId: 'person-1',
    channel: InvitationChannel.Email,
    destination: 'maria@exemplo.com',
    tokenHash: `hash:${TOKEN}`,
    context: 'onboarding',
    expiresAt,
    roleId,
    now: new Date('2026-09-28T12:00:00Z'),
  });
  invitation.pullDomainEvents();
  return invitation;
}

function setup(
  options: {
    invitations?: Invitation[];
    users?: User[];
    memberships?: CondominiumMembership[];
    roles?: Role[];
    blockedTenants?: string[];
  } = {},
) {
  const invitations = new InMemoryInvitationRepository(
    options.invitations ?? [pendingInvitation()],
  );
  const users = new InMemoryUserRepository(options.users ?? [invitedUser()]);
  const memberships = new InMemoryMembershipRepository(options.memberships ?? []);
  const roles = new InMemoryRoleRepository(options.roles ?? [residentRole()]);
  const refreshTokens = new InMemoryRefreshTokenRepository();
  const events = new RecordingEventPublisher();
  const transaction = new ImmediateTransactionRunner();
  const useCase = new AcceptInvitationUseCase(
    invitations,
    users,
    memberships,
    roles,
    refreshTokens,
    new FakePasswordHasher(),
    new FakeAccessTokenIssuer(),
    new SequentialRefreshTokenGenerator(),
    new SequentialInvitationTokenGenerator(),
    SESSION_TEST_OPTIONS,
    transaction,
    events,
    new FixedClock(NOW),
    new FakeTenantAccess(options.blockedTenants),
  );
  return { useCase, invitations, users, memberships, refreshTokens, events, transaction };
}

describe('AcceptInvitationUseCase', () => {
  let context: ReturnType<typeof setup>;

  beforeEach(() => {
    context = setup();
  });

  it('ativa o acesso, cria o vínculo como morador e abre a sessão', async () => {
    const session = await context.useCase.execute({ token: TOKEN, password: PASSWORD });

    expect(session.accessToken).toBe('access:user-1:tenant-1');
    expect(session.refreshToken).toBe('raw-token-1');
    expect(context.users.saved[0].status).toBe(UserStatus.Active);
    expect(context.users.saved[0].passwordHash).toBe(`hashed:${PASSWORD}`);
    expect(context.users.saved[0].lastLoginAt).toEqual(NOW);
    expect(context.refreshTokens.tokens).toHaveLength(1);
  });

  it('consome o convite e publica o aceite depois do commit', async () => {
    await context.useCase.execute({ token: TOKEN, password: PASSWORD });

    expect(context.invitations.saved[0].status).toBe(InvitationStatus.Accepted);
    expect(context.invitations.saved[0].usedAt).toEqual(NOW);
    expect(context.transaction.calls).toBe(1);
    expect(context.events.published.map((event) => event.name)).toEqual([
      'identity.invitation.accepted',
    ]);
  });

  it('atribui o papel morador do condomínio', async () => {
    await context.useCase.execute({ token: TOKEN, password: PASSWORD });

    const membership = await context.memberships.findForUserAndCondominium('user-1', 'cond-1');
    expect(membership?.roleIds).toEqual(['role-morador']);
    expect(membership?.isActive).toBe(true);
  });

  it('cria vínculo sem papel quando o condomínio não tem o papel morador', async () => {
    const withoutRole = setup({ roles: [] });

    await withoutRole.useCase.execute({ token: TOKEN, password: PASSWORD });

    const membership = await withoutRole.memberships.findForUserAndCondominium('user-1', 'cond-1');
    expect(membership?.roleIds).toEqual([]);
  });

  it('reativa vínculo suspenso em vez de criar outro', async () => {
    const suspended = CondominiumMembership.restore('membership-1', {
      userId: 'user-1',
      condominiumId: 'cond-1',
      status: MembershipStatus.Suspended,
      roleIds: ['role-morador'],
    });
    const rejoin = setup({ memberships: [suspended] });

    await rejoin.useCase.execute({ token: TOKEN, password: PASSWORD });

    expect(suspended.isActive).toBe(true);
  });

  it('concede o papel do convite em vez de morador (ADR-0020)', async () => {
    const withRole = setup({ invitations: [pendingInvitation(undefined, 'role-administrador')] });

    await withRole.useCase.execute({ token: TOKEN, password: PASSWORD });

    const membership = await withRole.memberships.findForUserAndCondominium('user-1', 'cond-1');
    expect(membership?.roleIds).toEqual(['role-administrador']);
  });

  it('publica a reativação do vínculo junto do aceite', async () => {
    const suspended = CondominiumMembership.restore('membership-1', {
      userId: 'user-1',
      condominiumId: 'cond-1',
      status: MembershipStatus.Suspended,
      roleIds: ['role-morador'],
    });
    const rejoin = setup({ memberships: [suspended] });

    await rejoin.useCase.execute({ token: TOKEN, password: PASSWORD });

    expect(rejoin.events.published.map((event) => event.name)).toEqual([
      'identity.invitation.accepted',
      'identity.membership.reactivated',
    ]);
  });

  it('não aceita token desconhecido', async () => {
    await expect(
      context.useCase.execute({ token: 'nao-existe', password: PASSWORD }),
    ).rejects.toBeInstanceOf(InvitationInvalidError);
  });

  it('marca convite vencido como expirado e recusa o aceite', async () => {
    const expired = setup({ invitations: [pendingInvitation(new Date('2026-09-29T11:00:00Z'))] });

    await expect(
      expired.useCase.execute({ token: TOKEN, password: PASSWORD }),
    ).rejects.toBeInstanceOf(InvitationExpiredError);
    expect(expired.invitations.saved[0].status).toBe(InvitationStatus.Expired);
  });

  it('não aceita convite já usado', async () => {
    const used = pendingInvitation();
    used.accept(NOW);
    const reuse = setup({ invitations: [used] });

    await expect(
      reuse.useCase.execute({ token: TOKEN, password: PASSWORD }),
    ).rejects.toBeInstanceOf(InvitationInvalidError);
  });

  it('não aceita convite sem acesso correspondente', async () => {
    const orphan = setup({ users: [] });

    await expect(
      orphan.useCase.execute({ token: TOKEN, password: PASSWORD }),
    ).rejects.toBeInstanceOf(InvitationInvalidError);
  });

  it('recusa senha fora do tamanho mínimo antes de tocar no convite', async () => {
    await expect(
      context.useCase.execute({ token: TOKEN, password: 'curta' }),
    ).rejects.toBeInstanceOf(InvalidValueError);
    expect(context.invitations.saved).toHaveLength(0);
  });

  it('não ativa usuário bloqueado', async () => {
    const blocked = invitedUser();
    blocked.block();
    const withBlocked = setup({ users: [blocked] });

    await expect(
      withBlocked.useCase.execute({ token: TOKEN, password: PASSWORD }),
    ).rejects.toBeInstanceOf(UserBlockedError);
  });

  it('convite de tenant suspenso não é aceito e continua pendente', async () => {
    const blocked = setup({ blockedTenants: ['tenant-1'] });

    await expect(
      blocked.useCase.execute({ token: TOKEN, password: PASSWORD }),
    ).rejects.toMatchObject({ code: 'TENANT_ACCESS_BLOCKED' });
    expect(blocked.invitations.saved).toHaveLength(0);
    expect(blocked.users.saved).toHaveLength(0);
  });
});
