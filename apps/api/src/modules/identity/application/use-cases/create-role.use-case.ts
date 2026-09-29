import { Inject, Injectable } from '@nestjs/common';
import { Role } from '../../domain/entities/role';
import { RoleNameTakenError } from '../../domain/errors';
import type { PermissionKey } from '../../domain/permissions';
import { ROLE_REPOSITORY, type RoleRepository } from '../ports/role.repository';

export interface CreateRoleCommand {
  condominiumId: string;
  name: string;
  permissionKeys: PermissionKey[];
}

@Injectable()
export class CreateRoleUseCase {
  constructor(@Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository) {}

  async execute(command: CreateRoleCommand): Promise<Role> {
    const role = Role.create({
      condominiumId: command.condominiumId,
      name: command.name,
      permissionKeys: command.permissionKeys,
    });

    if (await this.roles.existsWithName(command.condominiumId, role.name)) {
      throw new RoleNameTakenError();
    }

    await this.roles.save(role);
    return role;
  }
}
