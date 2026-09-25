import type { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../../../core/config/env.validation';
import { Cpf } from '../../../../shared/domain/value-objects/cpf';
import { HmacCpfHasher } from './hmac-cpf-hasher';

function hasherWith(secret: string): HmacCpfHasher {
  const config = { get: () => secret } as unknown as ConfigService<EnvironmentVariables, true>;
  return new HmacCpfHasher(config);
}

const cpf = Cpf.create('529.982.247-25');

describe('HmacCpfHasher', () => {
  it('gera o mesmo hash para o mesmo CPF e segredo', () => {
    const hasher = hasherWith('segredo-de-teste');

    expect(hasher.hash(cpf)).toBe(hasher.hash(Cpf.create('52998224725')));
  });

  it('gera hashes diferentes com segredos diferentes', () => {
    expect(hasherWith('segredo-a').hash(cpf)).not.toBe(hasherWith('segredo-b').hash(cpf));
  });

  it('não expõe os dígitos do CPF no hash', () => {
    expect(hasherWith('segredo-de-teste').hash(cpf)).not.toContain('52998224725');
  });

  it('produz hash hexadecimal de 64 caracteres', () => {
    expect(hasherWith('segredo-de-teste').hash(cpf)).toMatch(/^[0-9a-f]{64}$/);
  });
});
