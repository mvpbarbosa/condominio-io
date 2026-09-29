import type { Role } from '../../domain/entities/role';

export const ROLE_REPOSITORY = Symbol('RoleRepository');

export interface RoleRepository {
  findByIdForCondominium(id: string, condominiumId: string): Promise<Role | null>;
  findByNameForCondominium(condominiumId: string, name: string): Promise<Role | null>;
  findByCondominium(condominiumId: string): Promise<Role[]>;
  existsWithName(condominiumId: string, name: string): Promise<boolean>;
  save(role: Role): Promise<void>;
}
