import type { Role } from '../../domain/entities/role';
import type { RoleRepository } from '../ports/role.repository';

export class InMemoryRoleRepository implements RoleRepository {
  readonly saved: Role[] = [];
  private readonly byId = new Map<string, Role>();

  constructor(roles: Role[] = []) {
    for (const role of roles) this.byId.set(role.id, role);
  }

  findByIdForCondominium(id: string, condominiumId: string): Promise<Role | null> {
    const role = this.byId.get(id);
    return Promise.resolve(role && role.condominiumId === condominiumId ? role : null);
  }

  findManyForCondominium(ids: string[], condominiumId: string): Promise<Role[]> {
    return Promise.resolve(
      ids
        .map((id) => this.byId.get(id))
        .filter((role): role is Role => role !== undefined && role.condominiumId === condominiumId),
    );
  }

  findByNameForCondominium(condominiumId: string, name: string): Promise<Role | null> {
    const found = [...this.byId.values()].find(
      (role) => role.condominiumId === condominiumId && role.name === name,
    );
    return Promise.resolve(found ?? null);
  }

  findByCondominium(condominiumId: string): Promise<Role[]> {
    return Promise.resolve(
      [...this.byId.values()].filter((role) => role.condominiumId === condominiumId),
    );
  }

  existsWithName(condominiumId: string, name: string): Promise<boolean> {
    return Promise.resolve(
      [...this.byId.values()].some(
        (role) => role.condominiumId === condominiumId && role.name === name,
      ),
    );
  }

  save(role: Role): Promise<void> {
    this.byId.set(role.id, role);
    this.saved.push(role);
    return Promise.resolve();
  }
}
