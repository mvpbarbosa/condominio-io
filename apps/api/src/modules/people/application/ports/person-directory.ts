export const PERSON_DIRECTORY = Symbol('PersonDirectory');

export interface PersonView {
  id: string;
  tenantId: string;
  fullName: string;
  phone?: string;
  cpfLast4?: string;
}

export interface CreatePersonInput {
  tenantId: string;
  fullName: string;
  phone?: string;
  cpf?: string;
}

export interface UpdatePersonContactInput {
  personId: string;
  tenantId: string;
  fullName?: string;
  phone?: string;
}

// Person pertence ao identity. Este contexto só precisa de uma visão dela, então a dependência
// entre módulos fica no adaptador de infraestrutura (ADR-0011).
export interface PersonDirectory {
  findById(personId: string, tenantId: string): Promise<PersonView | null>;
  findByCpf(cpf: string, tenantId: string): Promise<PersonView | null>;
  findByUserId(userId: string): Promise<PersonView | null>;
  create(input: CreatePersonInput): Promise<PersonView>;
  updateContact(input: UpdatePersonContactInput): Promise<PersonView>;
}
