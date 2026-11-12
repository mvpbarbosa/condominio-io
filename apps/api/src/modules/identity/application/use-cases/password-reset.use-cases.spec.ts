import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { CondominiumMembership } from '../../domain/entities/condominium-membership';
import { RefreshToken } from '../../domain/entities/refresh-token';
import {
  MemberNotFoundError,
  PasswordResetInvalidError,
  PasswordResetNotAllowedError,
  TenantAccessBlockedError,
} from '../../domain/errors';
import { PasswordChanged } from '../../domain/events/password-changed.event';
import {
  activeUser,
  FakeAccessTokenIssuer,
  FakePasswordHasher,
  FakeTenantAccess,
  FixedClock,
  InMemoryMembershipRepository,
  InMemoryPersonRepository,
  InMemoryRefreshTokenRepository,
  InMemoryUserRepository,
  invitedUser,
  samplePerson,
  SequentialRefreshTokenGenerator,
  SESSION_TEST_OPTIONS,
} from './identity.fixtures';
import { ImmediateTransactionRunner, RecordingEventPublisher } from './invitation.fixtures';
import {
  InMemoryPasswordResetRepository,
  PASSWORD_RESET_TEST_OPTIONS,
  RecordingMailSender,
  SequentialPasswordResetTokenGenerator,
  TEST_APP_LINKS,
} from './password-reset.fixtures';
import {
  MAX_RESET_REQUESTS_PER_HOUR,
  PasswordResetDelivery,
  PasswordResetIssuer,
  RequestPasswordResetUseCase,
} from './request-password-reset.use-case';
import { ResetPasswordUseCase } from './reset-password.use-case';
import { SendMemberPasswordResetUseCase } from './send-member-password-reset.use-case';

const NOW = new Date('2026-10-22T12:00:00Z');
const MINUTE = 60_000;

// Uma lista nova por teste: suspender um membro não pode vazar para o teste seguinte.
function members(): CondominiumMembership[] {
  return [
    CondominiumMembership.create({ id: 'm-ativo', userId: 'user-1', condominiumId: 'cond-1' }),
    CondominiumMembership.create({
      id: 'm-convidado',
      userId: 'user-invited',
      condominiumId: 'cond-1',
    }),
  ];
}

function setup(options: { blockedTenants?: string[]; mailEnabled?: boolean } = {}) {
  const user = activeUser();
  const users = new InMemoryUserRepository([user, invitedUser()]);
  const resets = new InMemoryPasswordResetRepository();
  const tokens = new SequentialPasswordResetTokenGenerator();
  const mail = new RecordingMailSender(options.mailEnabled ?? true);
  const clock = new FixedClock(NOW);
  const tenants = new FakeTenantAccess(options.blockedTenants ?? []);
  const refreshTokens = new InMemoryRefreshTokenRepository();
  const events = new RecordingEventPublisher();
  const memberships = new InMemoryMembershipRepository(members());
  const issuer = new PasswordResetIssuer(
    new InMemoryPersonRepository([samplePerson()]),
    resets,
    tokens,
    PASSWORD_RESET_TEST_OPTIONS,
    TEST_APP_LINKS,
    mail,
    clock,
  );
  const request = new RequestPasswordResetUseCase(users, tenants, issuer);
  const sendToMember = new SendMemberPasswordResetUseCase(
    memberships,
    users,
    issuer,
    events,
    clock,
  );
  const reset = new ResetPasswordUseCase(
    resets,
    tokens,
    users,
    refreshTokens,
    new FakePasswordHasher(),
    new FakeAccessTokenIssuer(),
    new SequentialRefreshTokenGenerator(),
    SESSION_TEST_OPTIONS,
    new ImmediateTransactionRunner(),
    events,
    tenants,
    clock,
  );
  return {
    user,
    users,
    resets,
    mail,
    clock,
    refreshTokens,
    events,
    memberships,
    request,
    reset,
    sendToMember,
  };
}

function tokenFrom(text: string | undefined): string {
  const token = /redefinir-senha\/(\S+)/.exec(text ?? '')?.[1];
  if (!token) throw new Error('email sem link');
  return token;
}

describe('RequestPasswordResetUseCase', () => {
  it('manda o link de uso único para quem tem acesso ativo', async () => {
    const context = setup();

    await context.request.execute({ email: 'MORADOR@condominio.io' });

    expect(context.mail.sent).toHaveLength(1);
    const [message] = context.mail.sent;
    expect(message?.to).toBe('morador@condominio.io');
    expect(message?.text).toContain('Olá, Maria.');
    expect(message?.text).toContain('60 minutos');
    expect(context.resets.resets).toHaveLength(1);
    expect(context.resets.resets[0]?.tokenHash).toBe(`hash:${tokenFrom(message?.text)}`);
    expect(context.resets.resets[0]?.expiresAt).toEqual(new Date(NOW.getTime() + 60 * MINUTE));
  });

  it('email sem conta, convidado sem senha e tenant suspenso não recebem nada, sem erro', async () => {
    const context = setup({ blockedTenants: [] });
    await context.request.execute({ email: 'ninguem@condominio.io' });
    await context.request.execute({ email: 'convidado@condominio.io' });
    expect(context.mail.sent).toHaveLength(0);

    const blocked = setup({ blockedTenants: ['tenant-1'] });
    await blocked.request.execute({ email: 'morador@condominio.io' });
    expect(blocked.mail.sent).toHaveLength(0);
    expect(blocked.resets.resets).toHaveLength(0);
  });

  it('pedido novo invalida o link anterior', async () => {
    const context = setup();
    await context.request.execute({ email: 'morador@condominio.io' });
    const first = tokenFrom(context.mail.sent[0]?.text);
    context.clock.set(new Date(NOW.getTime() + MINUTE));
    await context.request.execute({ email: 'morador@condominio.io' });

    await expect(
      context.reset.execute({ token: first, password: 'senha-senha-nova' }),
    ).rejects.toBeInstanceOf(PasswordResetInvalidError);
    await expect(
      context.reset.execute({
        token: tokenFrom(context.mail.sent[1]?.text),
        password: 'senha-senha-nova',
      }),
    ).resolves.toMatchObject({ accessToken: expect.any(String) as unknown });
  });

  it('limita os pedidos por conta numa hora, para ninguém encher a caixa de outra pessoa', async () => {
    const context = setup();
    for (let index = 0; index < MAX_RESET_REQUESTS_PER_HOUR + 2; index += 1) {
      await context.request.execute({ email: 'morador@condominio.io' });
    }

    expect(context.mail.sent).toHaveLength(MAX_RESET_REQUESTS_PER_HOUR);
    context.clock.set(new Date(NOW.getTime() + 61 * MINUTE));
    await context.request.execute({ email: 'morador@condominio.io' });
    expect(context.mail.sent).toHaveLength(MAX_RESET_REQUESTS_PER_HOUR + 1);
  });

  it('email em formato inválido é erro de validação', async () => {
    await expect(setup().request.execute({ email: 'sem-arroba' })).rejects.toBeInstanceOf(
      InvalidValueError,
    );
  });
});

describe('disponibilidade da recuperação', () => {
  it('sem email configurado, a recuperação não está disponível', () => {
    expect(setup().request.available).toBe(true);
    expect(setup({ mailEnabled: false }).request.available).toBe(false);
  });
});

describe('SendMemberPasswordResetUseCase', () => {
  const command = { tenantId: 'tenant-1', condominiumId: 'cond-1', membershipId: 'm-ativo' };

  it('manda ao membro o mesmo link do "Esqueci minha senha" e registra o envio', async () => {
    const context = setup();

    expect(await context.sendToMember.execute(command)).toBe(PasswordResetDelivery.Sent);

    expect(context.mail.sent.map((message) => message.to)).toEqual(['morador@condominio.io']);
    expect(context.resets.resets).toHaveLength(1);
    expect(context.events.published).toMatchObject([
      {
        name: 'identity.membership.password-reset-sent',
        membershipId: 'm-ativo',
        condominiumId: 'cond-1',
        userId: 'user-1',
      },
    ]);
  });

  it('diz quando o ambiente não envia email ou a conta já recebeu links demais', async () => {
    const disabled = setup({ mailEnabled: false });
    expect(await disabled.sendToMember.execute(command)).toBe(PasswordResetDelivery.EmailDisabled);
    expect(disabled.events.published).toHaveLength(0);

    const busy = setup();
    for (let index = 0; index < MAX_RESET_REQUESTS_PER_HOUR; index += 1) {
      await busy.request.execute({ email: 'morador@condominio.io' });
    }
    expect(await busy.sendToMember.execute(command)).toBe(PasswordResetDelivery.TooManyRequests);
    expect(busy.mail.sent).toHaveLength(MAX_RESET_REQUESTS_PER_HOUR);
  });

  it('convidado sem senha e membro suspenso não recebem; membro de fora responde 404', async () => {
    const context = setup();

    await expect(
      context.sendToMember.execute({ ...command, membershipId: 'm-convidado' }),
    ).rejects.toBeInstanceOf(PasswordResetNotAllowedError);
    const active = await context.memberships.findByIdForCondominium('m-ativo', 'cond-1');
    active?.suspend(NOW);
    await expect(context.sendToMember.execute(command)).rejects.toBeInstanceOf(
      PasswordResetNotAllowedError,
    );
    await expect(
      context.sendToMember.execute({ ...command, condominiumId: 'cond-2' }),
    ).rejects.toBeInstanceOf(MemberNotFoundError);
    expect(context.mail.sent).toHaveLength(0);
  });
});

describe('ResetPasswordUseCase', () => {
  async function requested() {
    const context = setup();
    await context.request.execute({ email: 'morador@condominio.io' });
    return { ...context, token: tokenFrom(context.mail.sent[0]?.text) };
  }

  it('troca a senha, derruba as outras sessões, abre uma nova e registra o evento', async () => {
    const context = await requested();
    const other = context.refreshTokens;
    const old = RefreshToken.issue({
      userId: context.user.id,
      tokenHash: 'sessao-antiga',
      expiresAt: new Date(NOW.getTime() + 86_400_000),
      createdAt: NOW,
    });
    await other.save(old);

    const session = await context.reset.execute({
      token: context.token,
      password: 'senha-senha-nova',
    });

    expect(session.accessToken).toBeTruthy();
    expect(context.user.passwordHash).toBe('hashed:senha-senha-nova');
    expect(old.isActive(NOW)).toBe(false);
    expect(other.tokens.at(-1)?.isActive(NOW)).toBe(true);
    expect(context.events.published.some((event) => event instanceof PasswordChanged)).toBe(true);
    expect(context.resets.resets[0]?.usedAt).toEqual(NOW);
  });

  it('o link vale uma vez só', async () => {
    const context = await requested();
    await context.reset.execute({ token: context.token, password: 'senha-senha-nova' });

    await expect(
      context.reset.execute({ token: context.token, password: 'senha-senha-outra' }),
    ).rejects.toBeInstanceOf(PasswordResetInvalidError);
    expect(context.user.passwordHash).toBe('hashed:senha-senha-nova');
  });

  it('link vencido ou desconhecido é recusado sem dizer qual dos dois', async () => {
    const context = await requested();
    context.clock.set(new Date(NOW.getTime() + 61 * MINUTE));

    await expect(
      context.reset.execute({ token: context.token, password: 'senha-senha-nova' }),
    ).rejects.toBeInstanceOf(PasswordResetInvalidError);
    await expect(
      context.reset.execute({ token: 'inventado', password: 'senha-senha-nova' }),
    ).rejects.toBeInstanceOf(PasswordResetInvalidError);
    expect(context.user.passwordHash).toBe('hashed:senha-valida');
  });

  it('senha nova curta é erro de validação, e o link continua valendo', async () => {
    const context = await requested();

    await expect(
      context.reset.execute({ token: context.token, password: 'curta' }),
    ).rejects.toBeInstanceOf(InvalidValueError);
    await expect(
      context.reset.execute({ token: context.token, password: 'senha-senha-nova' }),
    ).resolves.toBeDefined();
  });

  it('tenant suspenso depois do pedido não abre sessão', async () => {
    const context = await requested();
    const blockedReset = new ResetPasswordUseCase(
      context.resets,
      new SequentialPasswordResetTokenGenerator(),
      context.users,
      context.refreshTokens,
      new FakePasswordHasher(),
      new FakeAccessTokenIssuer(),
      new SequentialRefreshTokenGenerator(),
      SESSION_TEST_OPTIONS,
      new ImmediateTransactionRunner(),
      new RecordingEventPublisher(),
      new FakeTenantAccess(['tenant-1']),
      context.clock,
    );

    await expect(
      blockedReset.execute({ token: context.token, password: 'senha-senha-nova' }),
    ).rejects.toBeInstanceOf(TenantAccessBlockedError);
  });
});
