import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import type { Role } from '../../domain/entities/role';
import type { PermissionKey } from '../../domain/permissions';
import { CLOCK, type Clock } from '../ports/clock';
import { ROLE_REPOSITORY, type RoleRepository } from '../ports/role.repository';

export interface UpdateRolePermissionsCommand {
  roleId: string;
  condominiumId: string;
  permissionKeys: PermissionKey[];
}

@Injectable()
export class UpdateRolePermissionsUseCase {
  constructor(
    @Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: UpdateRolePermissionsCommand): Promise<Role> {
    // Busca escopada pelo condomínio do contexto: id de papel de outro condomínio responde 404.
    const role = await this.roles.findByIdForCondominium(command.roleId, command.condominiumId);
    if (!role) {
      throw new NotFoundException('Role not found');
    }

    role.replacePermissions(command.permissionKeys, this.clock.now());
    await this.roles.save(role);
    await this.events.publishAll(role.pullDomainEvents());
    return role;
  }
}
