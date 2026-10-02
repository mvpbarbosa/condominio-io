import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type {
  AuthorizationRepository,
  CondominiumAccess,
  MembershipContext,
} from '../../application/ports/authorization.repository';

@Injectable()
export class PrismaAuthorizationRepository implements AuthorizationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findCondominiumAccess(
    userId: string,
    condominiumId: string,
  ): Promise<CondominiumAccess | null> {
    const membership = await this.prisma.client().condominiumMembership.findFirst({
      // Tenant suspenso ou cancelado perde o acesso na hora, sem esperar o access token vencer.
      where: {
        userId,
        condominiumId,
        status: 'ACTIVE',
        condominium: { tenant: { status: 'ACTIVE' } },
      },
      include: {
        condominium: { select: { tenantId: true, timezone: true } },
        roles: {
          include: { role: { include: { permissions: { include: { permission: true } } } } },
        },
      },
    });
    if (!membership) return null;

    const permissions = new Set<string>();
    for (const membershipRole of membership.roles) {
      for (const rolePermission of membershipRole.role.permissions) {
        permissions.add(rolePermission.permission.key);
      }
    }

    return {
      membershipId: membership.id,
      condominiumId: membership.condominiumId,
      tenantId: membership.condominium.tenantId,
      timezone: membership.condominium.timezone,
      permissions: [...permissions],
    };
  }

  // Papéis globais vêm de user_roles, porque admin de plataforma não tem membership (ADR-0009).
  async findPlatformPermissions(userId: string): Promise<string[]> {
    const rows = await this.prisma.client().userRole.findMany({
      where: { userId, role: { condominiumId: null } },
      include: { role: { include: { permissions: { include: { permission: true } } } } },
    });

    const permissions = new Set<string>();
    for (const row of rows) {
      for (const rolePermission of row.role.permissions) {
        permissions.add(rolePermission.permission.key);
      }
    }
    return [...permissions];
  }

  async findMembershipContexts(userId: string): Promise<MembershipContext[]> {
    const rows = await this.prisma.client().condominiumMembership.findMany({
      where: { userId, status: 'ACTIVE', condominium: { tenant: { status: 'ACTIVE' } } },
      include: {
        condominium: { select: { name: true, timezone: true } },
        roles: {
          include: {
            role: {
              include: { permissions: { include: { permission: { select: { key: true } } } } },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return rows.map((row) => ({
      membershipId: row.id,
      condominiumId: row.condominiumId,
      condominiumName: row.condominium.name,
      timezone: row.condominium.timezone,
      roles: row.roles
        .map(({ role }) => ({ id: role.id, name: role.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      permissions: [
        ...new Set(
          row.roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.key)),
        ),
      ].sort(),
    }));
  }
}
