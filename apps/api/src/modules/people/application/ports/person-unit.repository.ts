import type { PersonUnit } from '../../domain/entities/person-unit';

export const PERSON_UNIT_REPOSITORY = Symbol('PersonUnitRepository');

export interface PersonUnitRepository {
  // Histórico inteiro da pessoa: a policy de RN-008 decide o que está ativo na data.
  findByPerson(personId: string): Promise<PersonUnit[]>;
  findActiveByPersonAndUnit(personId: string, unitId: string): Promise<PersonUnit | null>;
  findUnitIdsForUser(userId: string, condominiumId: string): Promise<string[]>;
  save(personUnit: PersonUnit): Promise<void>;
}
