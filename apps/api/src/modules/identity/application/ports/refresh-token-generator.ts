export const REFRESH_TOKEN_GENERATOR = Symbol('RefreshTokenGenerator');

export interface GeneratedRefreshToken {
  token: string;
  tokenHash: string;
}

// O token vai para o cliente; o banco guarda apenas o hash.
export interface RefreshTokenGenerator {
  generate(): GeneratedRefreshToken;
  hash(token: string): string;
}
