import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../../../core/config/env.validation';
import { JwtAccessTokenIssuer } from './jwt-access-token-issuer';

const SECRET = 'segredo-de-teste-com-tamanho-suficiente';

function createIssuer(secret = SECRET): { issuer: JwtAccessTokenIssuer; jwt: JwtService } {
  const jwt = new JwtService({});
  const config = {
    get: (key: string) => (key === 'JWT_ACCESS_SECRET' ? secret : 900),
  } as unknown as ConfigService<EnvironmentVariables, true>;
  return { issuer: new JwtAccessTokenIssuer(jwt, config), jwt };
}

const claims = { sub: 'user-1', tenantId: 'tenant-1' };

describe('JwtAccessTokenIssuer', () => {
  it('emite e valida o token com as claims', async () => {
    const { issuer } = createIssuer();

    const token = await issuer.issue(claims);

    await expect(issuer.verify(token)).resolves.toEqual(claims);
  });

  it('rejeita token assinado com outro segredo', async () => {
    const { issuer } = createIssuer();
    const other = createIssuer('outro-segredo-com-tamanho-suficiente');

    const token = await other.issuer.issue(claims);

    await expect(issuer.verify(token)).rejects.toThrow('Invalid access token');
  });

  it('rejeita token malformado', async () => {
    const { issuer } = createIssuer();

    await expect(issuer.verify('nao-e-um-jwt')).rejects.toThrow('Invalid access token');
  });

  it('rejeita token sem tenantId', async () => {
    const { issuer, jwt } = createIssuer();
    const token = await jwt.signAsync({}, { subject: 'user-1', secret: SECRET });

    await expect(issuer.verify(token)).rejects.toThrow('Invalid access token');
  });

  it('rejeita token expirado', async () => {
    const { issuer, jwt } = createIssuer();
    const token = await jwt.signAsync(
      { tenantId: 'tenant-1' },
      { subject: 'user-1', secret: SECRET, expiresIn: -1 },
    );

    await expect(issuer.verify(token)).rejects.toThrow('Invalid access token');
  });
});
