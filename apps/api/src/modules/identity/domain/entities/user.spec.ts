import { describe, expect, it } from 'vitest';
import { Email } from '../../../../shared/domain/value-objects/email';
import { User, UserStatus } from './user';

const input = {
  tenantId: 'tenant-1',
  personId: 'person-1',
  email: Email.create('morador@condominio.io'),
};

describe('User', () => {
  it('nasce convidado, sem senha e sem poder autenticar', () => {
    const user = User.invite(input);

    expect(user.status).toBe(UserStatus.Invited);
    expect(user.passwordHash).toBeUndefined();
    expect(user.canAuthenticate).toBe(false);
  });

  it('ativa ao definir a senha', () => {
    const user = User.invite(input);
    user.activate('hash-argon2');

    expect(user.status).toBe(UserStatus.Active);
    expect(user.canAuthenticate).toBe(true);
  });

  it('recusa ativação de usuário bloqueado', () => {
    const user = User.invite(input);
    user.block();

    expect(() => user.activate('hash-argon2')).toThrow('User is blocked');
  });

  it('bloqueia usuário ativo e impede autenticação', () => {
    const user = User.invite(input);
    user.activate('hash-argon2');
    user.block();

    expect(user.canAuthenticate).toBe(false);
  });

  it('registra o último login apenas quando ativo', () => {
    const user = User.invite(input);

    expect(() => user.recordLogin(new Date())).toThrow('User is not active');

    user.activate('hash-argon2');
    const at = new Date('2026-09-25T12:00:00Z');
    user.recordLogin(at);

    expect(user.lastLoginAt).toEqual(at);
  });

  it('troca a senha só de quem já ativou e registra o evento', () => {
    const invited = User.invite(input);
    expect(() => invited.changePassword('hash-novo', new Date())).toThrow('User is not active');

    const user = User.invite(input);
    user.activate('hash-argon2');
    const at = new Date('2026-10-02T12:00:00Z');
    user.changePassword('hash-novo', at);

    expect(user.passwordHash).toBe('hash-novo');
    expect(user.pullDomainEvents()).toMatchObject([
      {
        name: 'identity.user.password-changed',
        userId: user.id,
        tenantId: 'tenant-1',
        occurredAt: at,
      },
    ]);
  });

  it('não serializa o hash de senha', () => {
    const user = User.invite(input);
    user.activate('hash-argon2');

    expect(JSON.stringify(user)).not.toContain('hash-argon2');
    expect(user.toJSON()).toEqual({
      id: user.id,
      tenantId: 'tenant-1',
      personId: 'person-1',
      email: 'morador@condominio.io',
      status: UserStatus.Active,
    });
  });
});
