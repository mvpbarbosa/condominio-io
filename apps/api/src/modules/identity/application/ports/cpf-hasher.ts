import type { Cpf } from '../../../../shared/domain/value-objects/cpf';

export const CPF_HASHER = Symbol('CpfHasher');

// O domínio guarda o CPF; a derivação do hash depende de segredo da aplicação (ADR-0004).
export interface CpfHasher {
  hash(cpf: Cpf): string;
}
