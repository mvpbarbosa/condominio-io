export const PASSWORD_RESET_OPTIONS = Symbol('PasswordResetOptions');

export interface PasswordResetOptions {
  ttlMinutes: number;
}
