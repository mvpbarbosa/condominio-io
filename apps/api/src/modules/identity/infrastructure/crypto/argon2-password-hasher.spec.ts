import { describe, expect, it } from 'vitest';
import { Argon2PasswordHasher } from './argon2-password-hasher';

const hasher = new Argon2PasswordHasher();

describe('Argon2PasswordHasher', () => {
  it('gera hash argon2id que valida a senha original', async () => {
    const hash = await hasher.hash('senha-do-morador');

    expect(hash).toMatch(/^\$argon2id\$/);
    await expect(hasher.verify(hash, 'senha-do-morador')).resolves.toBe(true);
  });

  it('não valida senha errada', async () => {
    const hash = await hasher.hash('senha-do-morador');

    await expect(hasher.verify(hash, 'outra-senha')).resolves.toBe(false);
  });

  it('gera hashes diferentes para a mesma senha', async () => {
    const [first, second] = await Promise.all([hasher.hash('mesma'), hasher.hash('mesma')]);

    expect(first).not.toBe(second);
  });

  it('retorna falso para hash inválido em vez de lançar', async () => {
    await expect(hasher.verify('nao-e-um-hash', 'qualquer')).resolves.toBe(false);
  });

  it('não guarda a senha dentro do hash', async () => {
    const hash = await hasher.hash('senha-secreta');

    expect(hash).not.toContain('senha-secreta');
  });
});
