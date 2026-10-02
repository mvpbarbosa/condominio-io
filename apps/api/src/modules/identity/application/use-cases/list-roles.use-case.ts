import { Inject, Injectable } from '@nestjs/common';
import type { Role } from '../../domain/entities/role';
import { ROLE_REPOSITORY, type RoleRepository } from '../ports/role.repository';

@Injectable()
export class ListRolesUseCase {
  constructor(@Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository) {}

  execute(condominiumId: string): Promise<Role[]> {
    return this.roles.findByCondominium(condominiumId);
  }
}
