import { AdministrativeCapacityError } from '../errors';

// RN-065: o condomínio mantém alguém que administra papéis. Sem ninguém com role.manage, nenhum
// membro devolve acesso a outro, e a plataforma não entra em condomínio (RN-071/072).
export function assertAdministrativeCapacity(remainingAdministrators: number): void {
  if (remainingAdministrators < 1) {
    throw new AdministrativeCapacityError();
  }
}
