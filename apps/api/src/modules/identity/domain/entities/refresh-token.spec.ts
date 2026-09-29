import { describe, expect, it } from 'vitest';
import { RefreshToken } from './refresh-token';

const NOW = new Date('2026-09-25T12:00:00Z');
const LATER = new Date('2026-10-25T12:00:00Z');

function issue(): RefreshToken {
  return RefreshToken.issue({
    userId: 'user-1',
    tokenHash: 'hash-1',
    expiresAt: LATER,
    createdAt: NOW,
  });
}

describe('RefreshToken', () => {
  it('usa o próprio id como família no primeiro token do login', () => {
    const token = issue();

    expect(token.familyId).toBe(token.id);
    expect(token.isActive(NOW)).toBe(true);
  });

  it('deixa de estar ativo após expirar', () => {
    const token = issue();

    expect(token.isActive(new Date('2026-10-26T12:00:00Z'))).toBe(false);
  });

  it('revoga e mantém o primeiro instante de revogação', () => {
    const token = issue();
    token.revoke(NOW);
    token.revoke(LATER);

    expect(token.revokedAt).toEqual(NOW);
    expect(token.isActive(NOW)).toBe(false);
  });

  it('rotaciona mantendo a família e apontando para o substituto', () => {
    const token = issue();
    const rotatedAt = new Date('2026-09-26T12:00:00Z');

    const next = token.rotate({
      tokenHash: 'hash-2',
      expiresAt: new Date('2026-10-26T12:00:00Z'),
      at: rotatedAt,
    });

    expect(next.familyId).toBe(token.familyId);
    expect(next.userId).toBe('user-1');
    expect(next.tokenHash).toBe('hash-2');
    expect(next.isActive(rotatedAt)).toBe(true);

    expect(token.revokedAt).toEqual(rotatedAt);
    expect(token.replacedByTokenId).toBe(next.id);
    expect(token.isActive(rotatedAt)).toBe(false);
  });

  it('restaura o estado vindo do banco', () => {
    const token = RefreshToken.restore('token-1', {
      userId: 'user-1',
      familyId: 'family-1',
      tokenHash: 'hash-1',
      expiresAt: LATER,
      createdAt: NOW,
      revokedAt: NOW,
      replacedByTokenId: 'token-2',
    });

    expect(token.id).toBe('token-1');
    expect(token.familyId).toBe('family-1');
    expect(token.isActive(NOW)).toBe(false);
    expect(token.replacedByTokenId).toBe('token-2');
  });
});
