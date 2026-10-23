export const APP_LINKS = Symbol('AppLinks');

// Endereços do frontend que vão nos emails (APP_URL).
export interface AppLinks {
  invitation(token: string): string;
  passwordReset(token: string): string;
}
