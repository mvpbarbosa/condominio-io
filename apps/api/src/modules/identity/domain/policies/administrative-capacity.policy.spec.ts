import { describe, expect, it } from 'vitest';
import { AdministrativeCapacityError } from '../errors';
import { assertAdministrativeCapacity } from './administrative-capacity.policy';

describe('assertAdministrativeCapacity (RN-065)', () => {
  it('aceita a mudança quando sobra alguém que administra papéis', () => {
    expect(() => assertAdministrativeCapacity(1)).not.toThrow();
  });

  it('recusa a mudança que deixaria o condomínio sem administrador de papéis', () => {
    expect(() => assertAdministrativeCapacity(0)).toThrow(AdministrativeCapacityError);
  });
});
