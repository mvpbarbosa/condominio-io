import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type { PasswordResetRepository } from '../../application/ports/password-reset.repository';
import { PasswordReset } from '../../domain/entities/password-reset';
import { PasswordResetInvalidError } from '../../domain/errors';

@Injectable()
export class PrismaPasswordResetRepository implements PasswordResetRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByTokenHash(tokenHash: string): Promise<PasswordReset | null> {
    const row = await this.prisma.client().passwordResetToken.findUnique({ where: { tokenHash } });
    return row
      ? PasswordReset.restore(row.id, {
          userId: row.userId,
          tokenHash: row.tokenHash,
          expiresAt: row.expiresAt,
          createdAt: row.createdAt,
          usedAt: row.usedAt ?? undefined,
        })
      : null;
  }

  async saveReplacingOpen(reset: PasswordReset): Promise<void> {
    await this.prisma.runInTransaction(async () => {
      const tx = this.prisma.client();
      await tx.passwordResetToken.updateMany({
        where: { userId: reset.userId, usedAt: null },
        data: { usedAt: reset.createdAt },
      });
      await tx.passwordResetToken.create({
        data: {
          id: reset.id,
          userId: reset.userId,
          tokenHash: reset.tokenHash,
          expiresAt: reset.expiresAt,
          createdAt: reset.createdAt,
        },
      });
    });
  }

  async markUsed(reset: PasswordReset): Promise<void> {
    const { count } = await this.prisma.client().passwordResetToken.updateMany({
      where: { id: reset.id, usedAt: null },
      data: { usedAt: reset.usedAt ?? new Date() },
    });
    if (count === 0) {
      throw new PasswordResetInvalidError();
    }
  }

  countCreatedSince(userId: string, since: Date): Promise<number> {
    return this.prisma.client().passwordResetToken.count({
      where: { userId, createdAt: { gte: since } },
    });
  }
}
