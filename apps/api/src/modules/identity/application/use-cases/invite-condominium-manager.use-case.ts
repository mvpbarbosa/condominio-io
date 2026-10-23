import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { SYSTEM_ROLES } from '../../domain/permissions';
import { ROLE_REPOSITORY, type RoleRepository } from '../ports/role.repository';
import { TENANT_ACCESS, type TenantAccess } from '../ports/tenant-access';
import { CreateInvitationUseCase, type CreateInvitationResult } from './create-invitation.use-case';

export interface InviteCondominiumManagerCommand {
  condominiumId: string;
  fullName: string;
  email: string;
  phone?: string;
  cpf: string;
}

// Condomínio recém-criado não tem ninguém que convide: a plataforma convida o primeiro
// administrador, que tem role.manage e convida o síndico e os demais (ADR-0030). O aceite já
// concede o papel, e a plataforma não ganha acesso ao condomínio por isso (RN-071/072).
@Injectable()
export class InviteCondominiumManagerUseCase {
  constructor(
    @Inject(TENANT_ACCESS) private readonly tenants: TenantAccess,
    @Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository,
    private readonly createInvitation: CreateInvitationUseCase,
  ) {}

  async execute(command: InviteCondominiumManagerCommand): Promise<CreateInvitationResult> {
    const tenantId = await this.tenants.tenantOfCondominium(command.condominiumId);
    const manager = tenantId
      ? await this.roles.findByNameForCondominium(command.condominiumId, SYSTEM_ROLES.administrador)
      : null;
    if (!tenantId || !manager) {
      throw new NotFoundException({
        code: 'CONDOMINIUM_NOT_FOUND',
        message: 'Condominium not found',
      });
    }
    if (!(await this.tenants.isActive(tenantId))) {
      throw new ConflictException({ code: 'TENANT_NOT_ACTIVE', message: 'Tenant is not active' });
    }

    return this.createInvitation.execute({
      tenantId,
      condominiumId: command.condominiumId,
      fullName: command.fullName,
      email: command.email,
      phone: command.phone,
      cpf: command.cpf,
      context: 'onboarding',
      roleId: manager.id,
      canAssignRoles: true,
    });
  }
}
