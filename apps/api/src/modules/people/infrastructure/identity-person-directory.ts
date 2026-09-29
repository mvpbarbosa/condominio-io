import { Inject, Injectable } from '@nestjs/common';
import { Cpf } from '../../../shared/domain/value-objects/cpf';
import { Phone } from '../../../shared/domain/value-objects/phone';
import { CPF_HASHER, type CpfHasher } from '../../identity/application/ports/cpf-hasher';
import {
  PERSON_REPOSITORY,
  type PersonRepository,
} from '../../identity/application/ports/person.repository';
import {
  USER_REPOSITORY,
  type UserRepository,
} from '../../identity/application/ports/user.repository';
import { Person } from '../../identity/domain/entities/person';
import type {
  CreatePersonInput,
  PersonDirectory,
  PersonView,
  UpdatePersonContactInput,
} from '../application/ports/person-directory';
import { ResidentNotFoundError } from '../domain/errors';

function toView(person: Person): PersonView {
  return {
    id: person.id,
    tenantId: person.tenantId,
    fullName: person.fullName,
    phone: person.phone?.value,
    cpfLast4: person.cpfLast4,
  };
}

// Adaptador para o Person do identity. O CPF chega em texto só até aqui: o hash com segredo sai do
// CpfHasher do identity e o domínio de pessoas nunca vê o valor derivado (ADR-0004).
@Injectable()
export class IdentityPersonDirectory implements PersonDirectory {
  constructor(
    @Inject(PERSON_REPOSITORY) private readonly people: PersonRepository,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(CPF_HASHER) private readonly cpfHasher: CpfHasher,
  ) {}

  async findById(personId: string, tenantId: string): Promise<PersonView | null> {
    const person = await this.people.findByIdForTenant(personId, tenantId);
    return person ? toView(person) : null;
  }

  async findByCpf(cpf: string, tenantId: string): Promise<PersonView | null> {
    const hash = this.cpfHasher.hash(Cpf.create(cpf));
    const person = await this.people.findByCpfHashForTenant(hash, tenantId);
    return person ? toView(person) : null;
  }

  async findByUserId(userId: string): Promise<PersonView | null> {
    const user = await this.users.findByIdForSession(userId);
    if (!user) return null;
    return this.findById(user.personId, user.tenantId);
  }

  async create(input: CreatePersonInput): Promise<PersonView> {
    const cpf = input.cpf ? Cpf.create(input.cpf) : undefined;
    const person = Person.create({
      tenantId: input.tenantId,
      fullName: input.fullName,
      phone: input.phone ? Phone.create(input.phone) : undefined,
      cpf,
    });
    await this.people.save(person, cpf ? this.cpfHasher.hash(cpf) : undefined);
    return toView(person);
  }

  async updateContact(input: UpdatePersonContactInput): Promise<PersonView> {
    const person = await this.people.findByIdForTenant(input.personId, input.tenantId);
    if (!person) {
      throw new ResidentNotFoundError();
    }
    if (input.fullName) person.rename(input.fullName);
    if (input.phone) person.changePhone(Phone.create(input.phone));

    await this.people.save(person);
    return toView(person);
  }
}
