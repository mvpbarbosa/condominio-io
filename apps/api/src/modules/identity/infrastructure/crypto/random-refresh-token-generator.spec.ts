import { describe, expect, it } from 'vitest';
import { RandomRefreshTokenGenerator } from './random-refresh-token-generator';

const generator = new RandomRefreshTokenGenerator();

describe('RandomRefreshTokenGenerator', () => {
  it('gera token opaco em base64url com o hash correspondente', () => {
    const { token, tokenHash } = generator.generate();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tokenHash).toBe(generator.hash(token));
  });

  it('nunca repete o token', () => {
    const tokens = new Set(Array.from({ length: 50 }, () => generator.generate().token));

    expect(tokens.size).toBe(50);
  });

  it('gera hash hexadecimal que não contém o token', () => {
    const { token, tokenHash } = generator.generate();

    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash).not.toContain(token);
  });

  it('é estável para o mesmo token', () => {
    expect(generator.hash('token-fixo')).toBe(generator.hash('token-fixo'));
  });
});
