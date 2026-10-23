export const PASSWORD_RESET_TOKEN_GENERATOR = Symbol('PasswordResetTokenGenerator');

export interface GeneratedPasswordResetToken {
  token: string;
  tokenHash: string;
}

// O token só existe no link do email; o banco guarda o hash (ADR-0028).
export interface PasswordResetTokenGenerator {
  generate(): GeneratedPasswordResetToken;
  hash(token: string): string;
}
