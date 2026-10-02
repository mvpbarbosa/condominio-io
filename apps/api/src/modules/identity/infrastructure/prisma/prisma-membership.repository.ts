import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type { MembershipStatus } from '../../../../generated/prisma/enums';
import type {
  HolderExclusion,
  MembershipRepository,
} from '../../application/ports/membership.repository';
import type { CondominiumMembership } from '../../domain/entities/condominium-membership';
import type { PermissionKey } from '../../domain/permissions';
import { toMembership } from '../persistence-mappers/identity.mappers';

export function administrationLockKey(condominiumId: string): string {
  return `membership:administration:${condominiumId}`;
}

const WITH_ROLE_IDS = { roles: { select: { roleId: true } } };

@Injectable()
export class PrismaMembershipRepository implements MembershipRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findActiveByUser(userId: string): Promise<CondominiumMembership[]> {
    const rows = await this.prisma.client().condominiumMembership.findMany({
      where: { userId, status: 'ACTIVE' },
      include: WITH_ROLE_IDS,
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
      include: WITH_ROLE_IDS,
    });
    return row ? toMembership(row) : null;
  }

  async findByIdForCondominium(
    id: string,
    condominiumId: string,
  ): Promise<CondominiumMembership | null> {
    const row = await this.prisma.client().condominiumMembership.findFirst({
      where: { id, condominiumId },
      include: WITH_ROLE_IDS,
    });
    return row ? toMembership(row) : null;
  }

  countActiveWithPermission(
    condominiumId: string,
    permission: PermissionKey,
    excluding: HolderExclusion = {},
  ): Promise<number> {
    return this.prisma.client().condominiumMembership.count({
      where: {
        condominiumId,
        status: 'ACTIVE',
        user: { status: 'ACTIVE' },
        ...(excluding.membershipId ? { id: { not: excluding.membershipId } } : {}),
        roles: {
          some: {
            ...(excluding.roleId ? { roleId: { not: excluding.roleId } } : {}),
            role: { permissions: { some: { permission: { key: permission } } } },
          },
        },
      },
    });
  }

  // Trava de transação do Postgres, solta no commit ou no rollback, como a do ADR-0018: dois
  // síndicos rebaixando um ao outro ao mesmo tempo não passam juntos pela checagem do RN-065.
  async lockAdministration(condominiumId: string): Promise<void> {
    await this.prisma.client()
      .$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${administrationLockKey(condominiumId)}, 0))`;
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
