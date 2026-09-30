import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type { RoleRepository } from '../../application/ports/role.repository';
import { Role } from '../../domain/entities/role';
import type { PermissionKey } from '../../domain/permissions';

interface RoleRow {
  id: string;
  condominiumId: string | null;
  name: string;
  isSystemDefault: boolean;
  permissions: { permission: { key: string } }[];
}

function toRole(row: RoleRow): Role {
  return Role.restore(row.id, {
    condominiumId: row.condominiumId ?? undefined,
    name: row.name,
    isSystemDefault: row.isSystemDefault,
    permissionKeys: row.permissions.map((item) => item.permission.key as PermissionKey),
  });
}

const withPermissions = { permissions: { include: { permission: { select: { key: true } } } } };

@Injectable()
export class PrismaRoleRepository implements RoleRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByIdForCondominium(id: string, condominiumId: string): Promise<Role | null> {
    const row = await this.prisma.client().role.findFirst({
      where: { id, condominiumId },
      include: withPermissions,
    });
    return row ? toRole(row) : null;
  }

  async findManyForCondominium(ids: string[], condominiumId: string): Promise<Role[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.client().role.findMany({
      where: { id: { in: ids }, condominiumId },
      include: withPermissions,
    });
    return rows.map(toRole);
  }

  async findByNameForCondominium(condominiumId: string, name: string): Promise<Role | null> {
    const row = await this.prisma.client().role.findFirst({
      where: { condominiumId, name },
      include: withPermissions,
    });
    return row ? toRole(row) : null;
  }

  async findByCondominium(condominiumId: string): Promise<Role[]> {
    const rows = await this.prisma.client().role.findMany({
      where: { condominiumId },
      include: withPermissions,
      orderBy: { name: 'asc' },
    });
    return rows.map(toRole);
  }

  async existsWithName(condominiumId: string, name: string): Promise<boolean> {
    const found = await this.prisma.client().role.findFirst({
      where: { condominiumId, name },
      select: { id: true },
    });
    return found !== null;
  }

  // Permissões são parte do aggregate do papel: a lista é substituída na mesma transação.
  async save(role: Role): Promise<void> {
    const keys = [...role.permissionKeys];

    await this.prisma.runInTransaction(async () => {
      const tx = this.prisma.client();
      await tx.role.upsert({
        where: { id: role.id },
        create: {
          id: role.id,
          condominiumId: role.condominiumId ?? null,
          name: role.name,
          isSystemDefault: role.isSystemDefault,
        },
        update: { name: role.name },
      });

      const permissions = await tx.permission.findMany({ where: { key: { in: keys } } });
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      if (permissions.length > 0) {
        await tx.rolePermission.createMany({
          data: permissions.map((permission) => ({
            roleId: role.id,
            permissionId: permission.id,
          })),
        });
      }
    });
  }
}
