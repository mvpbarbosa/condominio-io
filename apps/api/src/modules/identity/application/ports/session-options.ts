export const SESSION_OPTIONS = Symbol('SessionOptions');

export interface SessionOptions {
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
}
