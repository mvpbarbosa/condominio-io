import type { PasswordReset } from '../../domain/entities/password-reset';

export const PASSWORD_RESET_REPOSITORY = Symbol('PasswordResetRepository');

export interface PasswordResetRepository {
  findByTokenHash(tokenHash: string): Promise<PasswordReset | null>;
  // Grava o novo pedido; os em aberto do mesmo usuário deixam de valer, para só o último link
  // enviado funcionar.
  saveReplacingOpen(reset: PasswordReset): Promise<void>;
  // Marca o uso só se o pedido ainda estiver aberto; já usado, recusa com PasswordResetInvalidError.
  markUsed(reset: PasswordReset): Promise<void>;
  countCreatedSince(userId: string, since: Date): Promise<number>;
}
