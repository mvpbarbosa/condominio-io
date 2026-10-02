import { beforeEach, describe, expect, it } from 'vitest';
import { RefreshToken } from '../../domain/entities/refresh-token';
import type { User } from '../../domain/entities/user';
import {
  activeUser,
  FakeAccessTokenIssuer,
  FakeTenantAccess,
  FixedClock,
  InMemoryRefreshTokenRepository,
  InMemoryUserRepository,
  SequentialRefreshTokenGenerator,
  SESSION_TEST_OPTIONS,
} from './identity.fixtures';
import { RefreshSessionUseCase } from './refresh-session.use-case';

const NOW = new Date('2026-09-25T12:00:00Z');
const EXPIRES_AT = new Date('2026-10-25T12:00:00Z');

function setup(user: User = activeUser(), tenants = new FakeTenantAccess()) {
  const refreshTokens = new InMemoryRefreshTokenRepository();
  const clock = new FixedClock(NOW);
  const generator = new SequentialRefreshTokenGenerator();
  const useCase = new RefreshSessionUseCase(
    refreshTokens,
    new InMemoryUserRepository([user]),
    new FakeAccessTokenIssuer(),
    generator,
    SESSION_TEST_OPTIONS,
    clock,
    tenants,
  );

  const issued = RefreshToken.issue({
    userId: user.id,
    tokenHash: generator.hash('raw-token-atual'),
    expiresAt: EXPIRES_AT,
    createdAt: NOW,
  });
  refreshTokens.tokens.push(issued);

  return { useCase, refreshTokens, clock, issued };
}

describe('RefreshSessionUseCase', () => {
  let context: ReturnType<typeof setup>;

  beforeEach(() => {
    context = setup();
  });

  it('rotaciona a sessão e devolve novo par de tokens', async () => {
    const session = await context.useCase.execute({ refreshToken: 'raw-token-atual' });

    expect(session.accessToken).toBe('access:user-1:tenant-1');
    expect(session.refreshToken).toBe('raw-token-1');
    expect(session.refreshTokenExpiresAt).toEqual(EXPIRES_AT);
  });

  it('revoga o token apresentado e aponta para o substituto', async () => {
    await context.useCase.execute({ refreshToken: 'raw-token-atual' });

    expect(context.issued.isActive(NOW)).toBe(false);
    expect(context.issued.replacedByTokenId).toBeDefined();
  });

  it('mantém a família entre rotações', async () => {
    await context.useCase.execute({ refreshToken: 'raw-token-atual' });
    const next = context.refreshTokens.tokens.at(-1);

    expect(next?.familyId).toBe(context.issued.familyId);
  });

  it('rejeita token desconhecido', async () => {
    await expect(
      context.useCase.execute({ refreshToken: 'token-que-nao-existe' }),
    ).rejects.toMatchObject({ code: 'SESSION_INVALID' });
  });

  it('rejeita token expirado', async () => {
    context.clock.set(new Date('2026-10-26T12:00:00Z'));

    await expect(
      context.useCase.execute({ refreshToken: 'raw-token-atual' }),
    ).rejects.toMatchObject({ code: 'SESSION_INVALID' });
  });

  it('detecta reuso de token já rotacionado e revoga a família', async () => {
    await context.useCase.execute({ refreshToken: 'raw-token-atual' });

    await expect(
      context.useCase.execute({ refreshToken: 'raw-token-atual' }),
    ).rejects.toMatchObject({ code: 'SESSION_REUSE_DETECTED' });
    expect(context.refreshTokens.revokedFamilies).toContain(context.issued.familyId);
  });

  it('trata token revogado sem substituto como sessão inválida, não como reuso', async () => {
    await context.refreshTokens.revokeFamily(context.issued.familyId, NOW);

    await expect(
      context.useCase.execute({ refreshToken: 'raw-token-atual' }),
    ).rejects.toMatchObject({ code: 'SESSION_INVALID' });
  });

  it('invalida a sessão quando o usuário deixa de poder autenticar', async () => {
    const blocked = activeUser();
    blocked.block();
    const blockedContext = setup(blocked);

    await expect(
      blockedContext.useCase.execute({ refreshToken: 'raw-token-atual' }),
    ).rejects.toMatchObject({ code: 'SESSION_INVALID' });
    expect(blockedContext.refreshTokens.revokedFamilies).toContain(blockedContext.issued.familyId);
  });

  it('tenant suspenso não renova a sessão, mas a família continua viva', async () => {
    const blocked = setup(activeUser(), new FakeTenantAccess(['tenant-1']));

    await expect(
      blocked.useCase.execute({ refreshToken: 'raw-token-atual' }),
    ).rejects.toMatchObject({ code: 'TENANT_ACCESS_BLOCKED' });
    expect(blocked.refreshTokens.revokedFamilies).toEqual([]);
  });
});
