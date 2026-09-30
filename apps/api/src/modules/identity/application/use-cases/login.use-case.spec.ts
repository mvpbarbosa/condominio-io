import { beforeEach, describe, expect, it } from 'vitest';
import { UserStatus } from '../../domain/entities/user';
import {
  activeUser,
  FakeAccessTokenIssuer,
  FakePasswordHasher,
  FakeTenantAccess,
  FixedClock,
  InMemoryRefreshTokenRepository,
  InMemoryUserRepository,
  invitedUser,
  SequentialRefreshTokenGenerator,
  SESSION_TEST_OPTIONS,
} from './identity.fixtures';
import { LoginUseCase } from './login.use-case';

const NOW = new Date('2026-09-25T12:00:00Z');

function setup(users = [activeUser()], tenants = new FakeTenantAccess()) {
  const userRepository = new InMemoryUserRepository(users);
  const refreshTokens = new InMemoryRefreshTokenRepository();
  const useCase = new LoginUseCase(
    userRepository,
    refreshTokens,
    new FakePasswordHasher(),
    new FakeAccessTokenIssuer(),
    new SequentialRefreshTokenGenerator(),
    SESSION_TEST_OPTIONS,
    new FixedClock(NOW),
    tenants,
  );
  return { useCase, userRepository, refreshTokens };
}

const credentials = { email: 'morador@condominio.io', password: 'senha-valida' };

describe('LoginUseCase', () => {
  let context: ReturnType<typeof setup>;

  beforeEach(() => {
    context = setup();
  });

  it('autentica e devolve o par de tokens', async () => {
    const session = await context.useCase.execute(credentials);

    expect(session.accessToken).toBe('access:user-1:tenant-1');
    expect(session.accessTokenExpiresInSeconds).toBe(900);
    expect(session.refreshToken).toBe('raw-token-1');
    expect(session.refreshTokenExpiresAt).toEqual(new Date('2026-10-25T12:00:00Z'));
  });

  it('normaliza o email informado', async () => {
    await expect(
      context.useCase.execute({ ...credentials, email: '  Morador@Condominio.IO ' }),
    ).resolves.toMatchObject({ accessToken: 'access:user-1:tenant-1' });
  });

  it('guarda apenas o hash do refresh token, com a família do login', async () => {
    await context.useCase.execute(credentials);
    const [stored] = context.refreshTokens.tokens;

    expect(stored.tokenHash).toBe('hash:raw-token-1');
    expect(stored.familyId).toBe(stored.id);
    expect(stored.isActive(NOW)).toBe(true);
  });

  it('registra o último login', async () => {
    await context.useCase.execute(credentials);

    expect(context.userRepository.saved).toHaveLength(1);
    expect(context.userRepository.saved[0].lastLoginAt).toEqual(NOW);
  });

  it('rejeita senha errada sem revelar o motivo', async () => {
    await expect(
      context.useCase.execute({ ...credentials, password: 'senha-errada' }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' });
  });

  it('rejeita email inexistente com o mesmo erro da senha errada', async () => {
    await expect(
      context.useCase.execute({ ...credentials, email: 'ninguem@condominio.io' }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('rejeita usuário convidado que ainda não definiu senha', async () => {
    const { useCase } = setup([invitedUser()]);

    await expect(
      useCase.execute({ email: 'convidado@condominio.io', password: 'senha-valida' }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('rejeita usuário bloqueado sem revelar o bloqueio', async () => {
    const blocked = activeUser();
    blocked.block();
    const { useCase } = setup([blocked]);

    expect(blocked.status).toBe(UserStatus.Blocked);
    await expect(useCase.execute(credentials)).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('rejeita email com formato inválido antes de consultar o banco', async () => {
    await expect(
      context.useCase.execute({ ...credentials, email: 'sem-arroba' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('não cria sessão quando as credenciais falham', async () => {
    await expect(
      context.useCase.execute({ ...credentials, password: 'errada' }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });

    expect(context.refreshTokens.tokens).toHaveLength(0);
    expect(context.userRepository.saved).toHaveLength(0);
  });

  it('senha certa em tenant suspenso ou cancelado não abre sessão (ADR-0021)', async () => {
    const blocked = setup([activeUser()], new FakeTenantAccess(['tenant-1']));

    await expect(blocked.useCase.execute(credentials)).rejects.toMatchObject({
      code: 'TENANT_ACCESS_BLOCKED',
    });
    expect(blocked.refreshTokens.tokens).toHaveLength(0);
  });

  it('senha errada em tenant suspenso continua respondendo credencial inválida', async () => {
    const blocked = setup([activeUser()], new FakeTenantAccess(['tenant-1']));

    await expect(
      blocked.useCase.execute({ ...credentials, password: 'senha-errada' }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });
});
