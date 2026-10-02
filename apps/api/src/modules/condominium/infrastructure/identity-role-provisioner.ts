import { Inject, Injectable } from '@nestjs/common';
import {
  ROLE_REPOSITORY,
  type RoleRepository,
} from '../../identity/application/ports/role.repository';
import { Role } from '../../identity/domain/entities/role';
import { DEFAULT_CONDOMINIUM_ROLES } from '../../identity/domain/permissions';
import type { CondominiumRoleProvisioner } from '../application/ports/condominium-role-provisioner';

// Adaptador do port: o catálogo de permissões e os papéis padrão pertencem ao identity, então a
// dependência entre módulos fica só aqui, na infraestrutura (ADR-0011).
@Injectable()
export class IdentityRoleProvisioner implements CondominiumRoleProvisioner {
  constructor(@Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository) {}

  async provisionDefaultRoles(condominiumId: string): Promise<void> {
    for (const [name, permissionKeys] of Object.entries(DEFAULT_CONDOMINIUM_ROLES)) {
      const role = Role.create({
        condominiumId,
        name,
        isSystemDefault: true,
        permissionKeys: [...permissionKeys],
      });
      await this.roles.save(role);
    }
  }
}
