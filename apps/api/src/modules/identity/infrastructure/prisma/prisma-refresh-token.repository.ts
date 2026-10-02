import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type { RefreshTokenRepository } from '../../application/ports/refresh-token.repository';
import type { RefreshToken } from '../../domain/entities/refresh-token';
import { toRefreshToken } from '../persistence-mappers/identity.mappers';

@Injectable()
export class PrismaRefreshTokenRepository implements RefreshTokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByHash(tokenHash: string): Promise<RefreshToken | null> {
    const row = await this.prisma.client().refreshToken.findUnique({ where: { tokenHash } });
    return row ? toRefreshToken(row) : null;
  }

  async save(token: RefreshToken): Promise<void> {
    await this.prisma.client().refreshToken.create({
      data: {
        id: token.id,
        userId: token.userId,
        familyId: token.familyId,
        tokenHash: token.tokenHash,
        expiresAt: token.expiresAt,
        createdAt: token.createdAt,
        revokedAt: token.revokedAt ?? null,
        replacedByTokenId: token.replacedByTokenId ?? null,
      },
    });
  }

  // Revogar o anterior e criar o substituto precisa ser atômico: uma falha no meio deixaria a
  // sessão sem token válido ou com dois válidos.
  async saveRotation(previous: RefreshToken, next: RefreshToken): Promise<void> {
    await this.prisma.runInTransaction(async () => {
      const tx = this.prisma.client();
      await tx.refreshToken.update({
        where: { id: previous.id },
        data: {
          revokedAt: previous.revokedAt ?? null,
          replacedByTokenId: previous.replacedByTokenId ?? null,
        },
      });
      await tx.refreshToken.create({
        data: {
          id: next.id,
          userId: next.userId,
          familyId: next.familyId,
          tokenHash: next.tokenHash,
          expiresAt: next.expiresAt,
          createdAt: next.createdAt,
        },
      });
    });
  }

  async revokeFamily(familyId: string, at: Date): Promise<void> {
    await this.prisma.client().refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: at },
    });
  }

  async revokeAllForUser(userId: string, at: Date): Promise<void> {
    await this.prisma.client().refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: at },
    });
  }
}
