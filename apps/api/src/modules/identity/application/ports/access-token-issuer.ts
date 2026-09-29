export const ACCESS_TOKEN_ISSUER = Symbol('AccessTokenIssuer');

export interface AccessTokenClaims {
  sub: string;
  tenantId: string;
}

export interface AccessTokenIssuer {
  issue(claims: AccessTokenClaims): Promise<string>;
  verify(token: string): Promise<AccessTokenClaims>;
}
