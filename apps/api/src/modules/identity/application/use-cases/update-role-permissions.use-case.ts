import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import type { Role } from '../../domain/entities/role';
import { PERMISSIONS, type PermissionKey } from '../../domain/permissions';
import { assertAdministrativeCapacity } from '../../domain/policies/administrative-capacity.policy';
import { CLOCK, type Clock } from '../ports/clock';
import { MEMBERSHIP_REPOSITORY, type MembershipRepository } from '../ports/membership.repository';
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
    @Inject(MEMBERSHIP_REPOSITORY) private readonly memberships: MembershipRepository,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: UpdateRolePermissionsCommand): Promise<Role> {
    const role = await this.transaction.run(async () => {
      await this.memberships.lockAdministration(command.condominiumId);
      // Busca escopada pelo condomínio do contexto: id de papel de outro condomínio responde 404.
      const role = await this.roles.findByIdForCondominium(command.roleId, command.condominiumId);
      if (!role) {
        throw new NotFoundException('Role not found');
      }

      const managedBefore = role.permissionKeys.includes(PERMISSIONS.roleManage);
      role.replacePermissions(command.permissionKeys, this.clock.now());
      // Tirar role.manage de um papel pode deixar o condomínio sem quem administre papéis (RN-065).
      if (managedBefore && !role.permissionKeys.includes(PERMISSIONS.roleManage)) {
        assertAdministrativeCapacity(
          await this.memberships.countActiveWithPermission(
            command.condominiumId,
            PERMISSIONS.roleManage,
            { roleId: role.id },
          ),
        );
      }
      await this.roles.save(role);
      return role;
    });

    await this.events.publishAll(role.pullDomainEvents());
    return role;
  }
}
