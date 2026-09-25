import type { User } from '../../domain/entities/user';

export const USER_REPOSITORY = Symbol('UserRepository');

export interface UserRepository {
  findByIdForTenant(id: string, tenantId: string): Promise<User | null>;
  findByEmailForTenant(email: string, tenantId: string): Promise<User | null>;
  save(user: User): Promise<void>;
}
