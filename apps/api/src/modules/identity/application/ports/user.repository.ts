import type { User } from '../../domain/entities/user';

export const USER_REPOSITORY = Symbol('UserRepository');

export interface UserRepository {
  findByIdForTenant(id: string, tenantId: string): Promise<User | null>;
  // Email é único na plataforma (ADR-0008), então o login não precisa do tenant.
  findByEmail(email: string): Promise<User | null>;
  // Só para fluxos em que o id vem de uma sessão nossa, nunca de entrada do cliente.
  findByIdForSession(id: string): Promise<User | null>;
  // O convite carrega a pessoa, e cada pessoa tem no máximo um acesso.
  findByPersonId(personId: string): Promise<User | null>;
  save(user: User): Promise<void>;
}
