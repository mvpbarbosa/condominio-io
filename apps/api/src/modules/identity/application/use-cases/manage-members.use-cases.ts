import { Inject, Injectable } from '@nestjs/common';
import type { Page, PageRequest } from '../../../../core/pagination/page';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import type { CondominiumMembership } from '../../domain/entities/condominium-membership';
import type { Role } from '../../domain/entities/role';
import { MemberNotFoundError, RoleNotFoundError } from '../../domain/errors';
import { PERMISSIONS } from '../../domain/permissions';
import { assertAdministrativeCapacity } from '../../domain/policies/administrative-capacity.policy';
import { CLOCK, type Clock } from '../ports/clock';
import {
  MEMBER_DIRECTORY,
  type MemberDirectory,
  type MemberFilter,
  type MemberView,
} from '../ports/member-directory';
import { MEMBERSHIP_REPOSITORY, type MembershipRepository } from '../ports/membership.repository';
import { ROLE_REPOSITORY, type RoleRepository } from '../ports/role.repository';

export interface MemberCommand {
  condominiumId: string;
  membershipId: string;
}

export interface ReplaceMemberRolesCommand extends MemberCommand {
  roleIds: string[];
}

function managesRoles(roles: Role[]): boolean {
  return roles.some((role) => role.permissionKeys.includes(PERMISSIONS.roleManage));
}

async function loadMember(
  memberships: MembershipRepository,
  command: MemberCommand,
): Promise<CondominiumMembership> {
  // Busca escopada pelo condomínio do contexto: membro de outro condomínio responde 404.
  const membership = await memberships.findByIdForCondominium(
    command.membershipId,
    command.condominiumId,
  );
  if (!membership) {
    throw new MemberNotFoundError();
  }
  return membership;
}

async function viewOf(
  directory: MemberDirectory,
  membership: CondominiumMembership,
): Promise<MemberView> {
  const view = await directory.findOne(membership.id, membership.condominiumId);
  if (!view) {
    throw new MemberNotFoundError();
  }
  return view;
}

@Injectable()
export class ListMembersUseCase {
  constructor(@Inject(MEMBER_DIRECTORY) private readonly directory: MemberDirectory) {}

  execute(filter: MemberFilter, page: PageRequest): Promise<Page<MemberView>> {
    return this.directory.findPage(filter, page);
  }
}

@Injectable()
export class ReplaceMemberRolesUseCase {
  constructor(
    @Inject(MEMBERSHIP_REPOSITORY) private readonly memberships: MembershipRepository,
    @Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository,
    @Inject(MEMBER_DIRECTORY) private readonly directory: MemberDirectory,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: ReplaceMemberRolesCommand): Promise<MemberView> {
    const roleIds = [...new Set(command.roleIds)];
    const membership = await this.transaction.run(async () => {
      await this.memberships.lockAdministration(command.condominiumId);
      const membership = await loadMember(this.memberships, command);
      const granted = await this.roles.findManyForCondominium(roleIds, command.condominiumId);
      if (granted.length !== roleIds.length) {
        throw new RoleNotFoundError('roleIds');
      }
      const current = await this.roles.findManyForCondominium(
        [...membership.roleIds],
        command.condominiumId,
      );

      if (membership.isActive && managesRoles(current) && !managesRoles(granted)) {
        assertAdministrativeCapacity(
          await this.memberships.countActiveWithPermission(
            command.condominiumId,
            PERMISSIONS.roleManage,
            { membershipId: membership.id },
          ),
        );
      }
      membership.replaceRoles(roleIds, this.clock.now());
      await this.memberships.save(membership);
      return membership;
    });

    await this.events.publishAll(membership.pullDomainEvents());
    return viewOf(this.directory, membership);
  }
}

@Injectable()
export class SuspendMemberUseCase {
  constructor(
    @Inject(MEMBERSHIP_REPOSITORY) private readonly memberships: MembershipRepository,
    @Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository,
    @Inject(MEMBER_DIRECTORY) private readonly directory: MemberDirectory,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: MemberCommand): Promise<MemberView> {
    const membership = await this.transaction.run(async () => {
      await this.memberships.lockAdministration(command.condominiumId);
      const membership = await loadMember(this.memberships, command);
      const roles = await this.roles.findManyForCondominium(
        [...membership.roleIds],
        command.condominiumId,
      );
      if (membership.isActive && managesRoles(roles)) {
        assertAdministrativeCapacity(
          await this.memberships.countActiveWithPermission(
            command.condominiumId,
            PERMISSIONS.roleManage,
            { membershipId: membership.id },
          ),
        );
      }
      membership.suspend(this.clock.now());
      await this.memberships.save(membership);
      return membership;
    });

    await this.events.publishAll(membership.pullDomainEvents());
    return viewOf(this.directory, membership);
  }
}

// Reativar só devolve capacidade administrativa, então não disputa a trava do RN-065.
@Injectable()
export class ReactivateMemberUseCase {
  constructor(
    @Inject(MEMBERSHIP_REPOSITORY) private readonly memberships: MembershipRepository,
    @Inject(MEMBER_DIRECTORY) private readonly directory: MemberDirectory,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: MemberCommand): Promise<MemberView> {
    const membership = await loadMember(this.memberships, command);
    membership.reactivate(this.clock.now());
    await this.memberships.save(membership);

    await this.events.publishAll(membership.pullDomainEvents());
    return viewOf(this.directory, membership);
  }
}
