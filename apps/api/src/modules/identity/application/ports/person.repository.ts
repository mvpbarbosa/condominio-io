import type { Person } from '../../domain/entities/person';

export const PERSON_REPOSITORY = Symbol('PersonRepository');

// Toda leitura é escopada por tenant: não existe findById puro em entidade tenant-scoped
// (docs/03, proteção contra IDOR).
export interface PersonRepository {
  findByIdForTenant(id: string, tenantId: string): Promise<Person | null>;
  findByCpfHashForTenant(cpfHash: string, tenantId: string): Promise<Person | null>;
  save(person: Person, cpfHash?: string): Promise<void>;
}
