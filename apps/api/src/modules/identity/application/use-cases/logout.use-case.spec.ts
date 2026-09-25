import { describe, expect, it } from 'vitest';
import { RefreshToken } from '../../domain/entities/refresh-token';
import {
  FixedClock,
  InMemoryRefreshTokenRepository,
  SequentialRefreshTokenGenerator,
} from './identity.fixtures';
import { LogoutUseCase } from './logout.use-case';

const NOW = new Date('2026-09-25T12:00:00Z');

function setup() {
  const refreshTokens = new InMemoryRefreshTokenRepository();
  const generator = new SequentialRefreshTokenGenerator();
  const useCase = new LogoutUseCase(refreshTokens, generator, new FixedClock(NOW));

  const issued = RefreshToken.issue({
    userId: 'user-1',
    tokenHash: generator.hash('raw-token-atual'),
    expiresAt: new Date('2026-10-25T12:00:00Z'),
    createdAt: NOW,
  });
  refreshTokens.tokens.push(issued);

  return { useCase, refreshTokens, issued };
}

describe('LogoutUseCase', () => {
  it('revoga a família da sessão apresentada', async () => {
    const { useCase, refreshTokens, issued } = setup();

    await useCase.execute({ refreshToken: 'raw-token-atual' });

    expect(refreshTokens.revokedFamilies).toEqual([issued.familyId]);
    expect(issued.isActive(NOW)).toBe(false);
  });

  it('ignora token desconhecido sem erro e sem revogar nada', async () => {
    const { useCase, refreshTokens } = setup();

    await expect(useCase.execute({ refreshToken: 'token-inexistente' })).resolves.toBeUndefined();
    expect(refreshTokens.revokedFamilies).toEqual([]);
  });

  it('é idempotente', async () => {
    const { useCase, refreshTokens, issued } = setup();

    await useCase.execute({ refreshToken: 'raw-token-atual' });
    await useCase.execute({ refreshToken: 'raw-token-atual' });

    expect(refreshTokens.revokedFamilies).toEqual([issued.familyId, issued.familyId]);
    expect(issued.revokedAt).toEqual(NOW);
  });
});
