import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { RefreshToken } from '../../domain/entities/refresh-token';
import { CurrentPasswordInvalidError } from '../../domain/errors';
import { ChangePasswordUseCase } from './change-password.use-case';
import {
  activeUser,
  FakePasswordHasher,
  FixedClock,
  InMemoryRefreshTokenRepository,
  InMemoryUserRepository,
  invitedUser,
} from './identity.fixtures';
import { ImmediateTransactionRunner, RecordingEventPublisher } from './invitation.fixtures';

const NOW = new Date('2026-10-02T12:00:00Z');
const LATER = new Date('2026-11-01T00:00:00Z');

function setup(user = activeUser({ password: 'senha-antiga' })) {
  const users = new InMemoryUserRepository([user]);
  const refreshTokens = new InMemoryRefreshTokenRepository();
  // Duas sessões do usuário em aparelhos diferentes e uma de outra pessoa.
  for (const [index, userId] of ['user-1', 'user-1', 'user-2'].entries()) {
    refreshTokens.tokens.push(
      RefreshToken.issue({ userId, tokenHash: `hash-${index}`, expiresAt: LATER, createdAt: NOW }),
    );
  }
  const events = new RecordingEventPublisher();
  const transaction = new ImmediateTransactionRunner();
  const useCase = new ChangePasswordUseCase(
    users,
    refreshTokens,
    new FakePasswordHasher(),
    transaction,
    events,
    new FixedClock(NOW),
  );
  return { useCase, users, refreshTokens, events, transaction, user };
}

describe('ChangePasswordUseCase', () => {
  it('troca a senha, derruba todas as sessões do usuário e publica o evento', async () => {
    const context = setup();

    await context.useCase.execute({
      userId: 'user-1',
      currentPassword: 'senha-antiga',
      newPassword: 'senha-nova-longa',
    });

    expect(context.user.passwordHash).toBe('hashed:senha-nova-longa');
    expect(context.users.saved).toContain(context.user);
    const active = context.refreshTokens.tokens.filter((token) => token.isActive(NOW));
    expect(active.map((token) => token.userId)).toEqual(['user-2']);
    expect(context.transaction.calls).toBe(1);
    expect(context.events.published.map((event) => event.name)).toEqual([
      'identity.user.password-changed',
    ]);
  });

  it('recusa senha atual errada sem tocar em nada', async () => {
    const context = setup();

    await expect(
      context.useCase.execute({
        userId: 'user-1',
        currentPassword: 'outra-coisa',
        newPassword: 'senha-nova-longa',
      }),
    ).rejects.toBeInstanceOf(CurrentPasswordInvalidError);

    expect(context.user.passwordHash).toBe('hashed:senha-antiga');
    expect(context.refreshTokens.tokens.every((token) => token.isActive(NOW))).toBe(true);
    expect(context.events.published).toHaveLength(0);
  });

  it('recusa senha nova fora do tamanho antes de gravar', async () => {
    const context = setup();

    await expect(
      context.useCase.execute({
        userId: 'user-1',
        currentPassword: 'senha-antiga',
        newPassword: 'curta',
      }),
    ).rejects.toBeInstanceOf(InvalidValueError);

    expect(context.users.saved).toHaveLength(0);
    expect(context.refreshTokens.tokens.every((token) => token.isActive(NOW))).toBe(true);
  });

  it('convidado sem senha não troca nada: a primeira senha vem do convite', async () => {
    const context = setup(invitedUser());

    await expect(
      context.useCase.execute({
        userId: 'user-invited',
        currentPassword: '',
        newPassword: 'senha-nova-longa',
      }),
    ).rejects.toBeInstanceOf(CurrentPasswordInvalidError);
  });
});
