import type { RefreshToken } from '../../domain/entities/refresh-token';

export const REFRESH_TOKEN_REPOSITORY = Symbol('RefreshTokenRepository');

export interface RefreshTokenRepository {
  // Busca por hash inclui tokens revogados e expirados: é assim que o reuso é detectado.
  findByHash(tokenHash: string): Promise<RefreshToken | null>;
  save(token: RefreshToken): Promise<void>;
  saveRotation(previous: RefreshToken, next: RefreshToken): Promise<void>;
  revokeFamily(familyId: string, at: Date): Promise<void>;
  // Todas as famílias do usuário, como depois da troca de senha.
  revokeAllForUser(userId: string, at: Date): Promise<void>;
}
