import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type { MembershipStatus } from '../../../../generated/prisma/enums';
import type { MembershipRepository } from '../../application/ports/membership.repository';
import type { CondominiumMembership } from '../../domain/entities/condominium-membership';
import { toMembership } from '../persistence-mappers/identity.mappers';

@Injectable()
export class PrismaMembershipRepository implements MembershipRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findActiveByUser(userId: string): Promise<CondominiumMembership[]> {
    const rows = await this.prisma.client().condominiumMembership.findMany({
      where: { userId, status: 'ACTIVE' },
      include: { roles: { select: { roleId: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toMembership);
  }

  async findForUserAndCondominium(
    userId: string,
    condominiumId: string,
  ): Promise<CondominiumMembership | null> {
    const row = await this.prisma.client().condominiumMembership.findUnique({
      where: { userId_condominiumId: { userId, condominiumId } },
      include: { roles: { select: { roleId: true } } },
    });
    return row ? toMembership(row) : null;
  }

  // Papéis são parte do aggregate: a lista é substituída junto, na mesma transação.
  async save(membership: CondominiumMembership): Promise<void> {
    const status = membership.status as MembershipStatus;

    await this.prisma.runInTransaction(async () => {
      const tx = this.prisma.client();
      await tx.condominiumMembership.upsert({
        where: { id: membership.id },
        create: {
          id: membership.id,
          userId: membership.userId,
          condominiumId: membership.condominiumId,
          status,
        },
        update: { status },
      });
      await tx.membershipRole.deleteMany({ where: { membershipId: membership.id } });
      if (membership.roleIds.length > 0) {
        await tx.membershipRole.createMany({
          data: membership.roleIds.map((roleId) => ({ membershipId: membership.id, roleId })),
        });
      }
    });
  }
}
